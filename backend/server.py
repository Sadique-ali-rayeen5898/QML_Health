"""QuantumPulse Health — FastAPI backend.
- Auth: email/password, JWT via bcrypt + PyJWT
- CSV ingestion for health data (diabetes + cardio features)
- Simulated 4-qubit Variational Quantum Classifier (VQC) risk prediction
- Per-user upload history in MongoDB
"""
from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import io
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Any, Dict

import jwt
import bcrypt
import numpy as np
import pandas as pd
from bson import ObjectId
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone
from emergentintegrations.llm.openai import OpenAISpeechToText, OpenAITextToSpeech
import re
import tempfile

# ---- Setup ----------------------------------------------------------------
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("quantumpulse")

mongo_url = os.environ["MONGO_URL"]
db_name = os.environ["DB_NAME"]
client = AsyncIOMotorClient(mongo_url)
db = client[db_name]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
ACCESS_TTL_MIN = 60 * 24  # 1 day for demo simplicity
REFRESH_TTL_DAYS = 14

app = FastAPI(title="QuantumPulse Health")
api = APIRouter(prefix="/api")

# ---- Password / JWT helpers ----------------------------------------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TTL_MIN),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "type": "refresh",
        "exp": datetime.now(timezone.utc) + timedelta(days=REFRESH_TTL_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none",
                        max_age=ACCESS_TTL_MIN * 60, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=True, samesite="none",
                        max_age=REFRESH_TTL_DAYS * 86400, path="/")

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user["_id"] = str(user["_id"])
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ---- Auth schemas & routes ------------------------------------------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: Optional[str] = None

class LoginIn(BaseModel):
    email: EmailStr
    password: str

@api.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    doc = {
        "email": email,
        "password_hash": hash_password(body.password),
        "name": body.name or email.split("@")[0],
        "role": "user",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.users.insert_one(doc)
    uid = str(result.inserted_id)
    access = create_access_token(uid, email)
    refresh = create_refresh_token(uid)
    set_auth_cookies(response, access, refresh)
    return {"id": uid, "email": email, "name": doc["name"], "role": "user", "access_token": access}

@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    uid = str(user["_id"])
    access = create_access_token(uid, email)
    refresh = create_refresh_token(uid)
    set_auth_cookies(response, access, refresh)
    return {"id": uid, "email": email, "name": user.get("name"), "role": user.get("role", "user"), "access_token": access}

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

@api.post("/auth/refresh")
async def refresh_endpoint(request: Request, response: Response):
    tok = request.cookies.get("refresh_token")
    if not tok:
        raise HTTPException(status_code=401, detail="No refresh token")
    try:
        payload = jwt.decode(tok, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Wrong token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        access = create_access_token(str(user["_id"]), user["email"])
        response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none",
                            max_age=ACCESS_TTL_MIN * 60, path="/")
        return {"ok": True}
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

# ---- Simulated 4-Qubit Variational Quantum Classifier --------------------
# Feature groups mapped to 4 qubits:
#   Q0 -> age, bmi
#   Q1 -> glucose, insulin
#   Q2 -> blood_pressure, cholesterol
#   Q3 -> smoke, heart_rate
FEATURE_MAP = {
    "q0": ["age", "bmi"],
    "q1": ["glucose", "insulin"],
    "q2": ["blood_pressure", "cholesterol"],
    "q3": ["smoke", "heart_rate"],
}
FEATURE_RANGES = {
    "age": (18, 90),
    "bmi": (15, 45),
    "glucose": (60, 250),
    "insulin": (0, 300),
    "blood_pressure": (60, 200),
    "cholesterol": (120, 320),
    "smoke": (0, 1),
    "heart_rate": (40, 140),
}
# risk weights (which qubits matter more per disease)
DIABETES_WEIGHTS = np.array([0.10, 0.55, 0.10, 0.25])   # glucose (Q1) dominates
CARDIO_WEIGHTS   = np.array([0.20, 0.15, 0.45, 0.20])   # BP/cholesterol (Q2) dominates

def _norm(v: float, lo: float, hi: float) -> float:
    if pd.isna(v):
        return 0.5
    v = max(lo, min(hi, float(v)))
    return (v - lo) / (hi - lo) if hi > lo else 0.5

def features_to_thetas(row: Dict[str, Any]) -> np.ndarray:
    """Map 8 clinical features -> 8 rotation angles in [0, pi]."""
    thetas = []
    for qkey in ["q0", "q1", "q2", "q3"]:
        for f in FEATURE_MAP[qkey]:
            lo, hi = FEATURE_RANGES[f]
            n = _norm(row.get(f, np.nan), lo, hi)
            thetas.append(n * np.pi)
    return np.array(thetas, dtype=float)  # length 8

def _kron_all(gates: List[np.ndarray]) -> np.ndarray:
    m = gates[0]
    for g in gates[1:]:
        m = np.kron(m, g)
    return m

def _ry(theta: float) -> np.ndarray:
    c, s = np.cos(theta / 2.0), np.sin(theta / 2.0)
    return np.array([[c, -s], [s, c]], dtype=complex)

def _rx(theta: float) -> np.ndarray:
    c, s = np.cos(theta / 2.0), np.sin(theta / 2.0)
    return np.array([[c, -1j * s], [-1j * s, c]], dtype=complex)

_H = (1 / np.sqrt(2)) * np.array([[1, 1], [1, -1]], dtype=complex)
_I = np.eye(2, dtype=complex)

def _cnot_matrix(control: int, target: int, n: int = 4) -> np.ndarray:
    dim = 2 ** n
    m = np.zeros((dim, dim), dtype=complex)
    for i in range(dim):
        bits = [(i >> (n - 1 - k)) & 1 for k in range(n)]
        if bits[control] == 1:
            bits[target] ^= 1
        j = 0
        for k in range(n):
            j |= bits[k] << (n - 1 - k)
        m[j, i] = 1
    return m

def simulate_4qubit_vqc(thetas: np.ndarray) -> Dict[str, Any]:
    """Run a simulated 4-qubit variational circuit.
    Layers:
      1) H on all qubits (superposition)
      2) RY(theta_2i) on qubit i, RX(theta_2i+1) on qubit i
      3) Entanglers: CNOT(0,1), CNOT(1,2), CNOT(2,3), CNOT(3,0)
    Returns per-qubit P(|1>) probabilities and full 16-length probability vector.
    """
    state = np.zeros(16, dtype=complex)
    state[0] = 1.0

    # 1. RY(θ_2i) — angle-encoding: P(|1>)=sin^2(θ/2)
    ry_layer = _kron_all([_ry(thetas[0]), _ry(thetas[2]), _ry(thetas[4]), _ry(thetas[6])])
    state = ry_layer @ state
    # 2. RX(θ_2i+1) — small extra rotation for expressivity
    rx_layer = _kron_all([_rx(thetas[1] * 0.3), _rx(thetas[3] * 0.3), _rx(thetas[5] * 0.3), _rx(thetas[7] * 0.3)])
    state = rx_layer @ state

    # 3. Sparse CNOT entanglement (kept light so encoding survives)
    for c, t in [(0, 1), (2, 3)]:
        state = _cnot_matrix(c, t) @ state

    # 4. Second RY layer with half strength — variational depth
    ry_layer2 = _kron_all([_ry(thetas[0] * 0.5), _ry(thetas[2] * 0.5), _ry(thetas[4] * 0.5), _ry(thetas[6] * 0.5)])
    state = ry_layer2 @ state

    probs = np.abs(state) ** 2
    probs = probs / probs.sum()

    # Marginal P(qubit=1) for each qubit
    q_probs = []
    for q in range(4):
        p1 = 0.0
        for i in range(16):
            bit = (i >> (3 - q)) & 1
            if bit == 1:
                p1 += probs[i]
        q_probs.append(float(p1))

    # Entanglement entropy proxy (von Neumann entropy of qubit 0 reduced density)
    # p1 for q0 — Bernoulli entropy
    p1_q0 = q_probs[0]
    eps = 1e-12
    entropy = -(p1_q0 * np.log2(p1_q0 + eps) + (1 - p1_q0) * np.log2(1 - p1_q0 + eps))

    return {
        "state_probs": probs.tolist(),
        "qubit_probs": q_probs,      # list of 4 floats — P(qi=1)
        "entanglement_entropy": float(entropy),
    }

def predict_risks(row: Dict[str, Any]) -> Dict[str, Any]:
    thetas = features_to_thetas(row)
    sim = simulate_4qubit_vqc(thetas)
    q = np.array(sim["qubit_probs"])
    diabetes_risk = float(np.clip(np.dot(DIABETES_WEIGHTS, q), 0, 1))
    cardio_risk = float(np.clip(np.dot(CARDIO_WEIGHTS, q), 0, 1))
    # Confidence: how far from 0.5 on average (higher = stronger signal)
    confidence = float(np.mean(np.abs(q - 0.5)) * 2)
    return {
        "thetas": thetas.tolist(),
        "qubit_probs": sim["qubit_probs"],
        "state_probs": sim["state_probs"],
        "entanglement_entropy": sim["entanglement_entropy"],
        "diabetes_risk": round(diabetes_risk * 100, 2),
        "cardio_risk": round(cardio_risk * 100, 2),
        "quantum_confidence": round(confidence * 100, 2),
    }

def risk_level(pct: float) -> str:
    if pct >= 70:
        return "High"
    if pct >= 40:
        return "Moderate"
    return "Low"

# ---- CSV ingestion --------------------------------------------------------
REQUIRED_COLS = list(FEATURE_RANGES.keys())  # 8 columns

def _clean_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]
    # Add missing columns with NaN so predict has something
    for c in REQUIRED_COLS:
        if c not in df.columns:
            df[c] = np.nan
    return df

def _run_batch(df: pd.DataFrame) -> Dict[str, Any]:
    df = _clean_dataframe(df)
    rows_out = []
    for idx, row in df.iterrows():
        r = row.to_dict()
        pid = r.get("patient_id") or r.get("id") or f"P{idx+1:04d}"
        pred = predict_risks(r)
        rows_out.append({
            "patient_id": str(pid),
            "age": None if pd.isna(r.get("age")) else float(r["age"]),
            "glucose": None if pd.isna(r.get("glucose")) else float(r["glucose"]),
            "blood_pressure": None if pd.isna(r.get("blood_pressure")) else float(r["blood_pressure"]),
            "bmi": None if pd.isna(r.get("bmi")) else float(r["bmi"]),
            "cholesterol": None if pd.isna(r.get("cholesterol")) else float(r["cholesterol"]),
            "insulin": None if pd.isna(r.get("insulin")) else float(r["insulin"]),
            "heart_rate": None if pd.isna(r.get("heart_rate")) else float(r["heart_rate"]),
            "smoke": None if pd.isna(r.get("smoke")) else float(r["smoke"]),
            "diabetes_risk": pred["diabetes_risk"],
            "cardio_risk": pred["cardio_risk"],
            "quantum_confidence": pred["quantum_confidence"],
            "diabetes_level": risk_level(pred["diabetes_risk"]),
            "cardio_level": risk_level(pred["cardio_risk"]),
            "qubit_probs": pred["qubit_probs"],
            "entanglement_entropy": pred["entanglement_entropy"],
        })
    diab = [r["diabetes_risk"] for r in rows_out]
    cardio = [r["cardio_risk"] for r in rows_out]
    summary = {
        "total_patients": len(rows_out),
        "high_diabetes_risk": sum(1 for x in diab if x >= 70),
        "high_cardio_risk": sum(1 for x in cardio if x >= 70),
        "avg_diabetes_risk": round(float(np.mean(diab)) if diab else 0.0, 2),
        "avg_cardio_risk": round(float(np.mean(cardio)) if cardio else 0.0, 2),
        "avg_quantum_confidence": round(float(np.mean([r["quantum_confidence"] for r in rows_out])) if rows_out else 0.0, 2),
    }
    columns = [c for c in REQUIRED_COLS if c in df.columns]
    return {"rows": rows_out, "summary": summary, "columns": columns}

# ---- Sample data ----------------------------------------------------------
def sample_dataframe() -> pd.DataFrame:
    rng = np.random.default_rng(42)
    n = 25
    data = {
        "patient_id": [f"P{i+1:03d}" for i in range(n)],
        "age": rng.integers(22, 78, n),
        "glucose": rng.integers(75, 220, n),
        "blood_pressure": rng.integers(70, 180, n),
        "bmi": np.round(rng.uniform(18, 40, n), 1),
        "cholesterol": rng.integers(140, 300, n),
        "insulin": rng.integers(10, 250, n),
        "heart_rate": rng.integers(55, 120, n),
        "smoke": rng.integers(0, 2, n),
    }
    return pd.DataFrame(data)

# ---- Endpoints ------------------------------------------------------------
@api.get("/")
async def root():
    return {"service": "QuantumPulse Health", "status": "ok"}

@api.post("/predict/csv")
async def predict_csv(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file")
    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {e}")
    if len(df) == 0:
        raise HTTPException(status_code=400, detail="CSV is empty")
    if len(df) > 500:
        df = df.head(500)
    result = _run_batch(df)
    record = {
        "user_id": user["_id"],
        "filename": file.filename,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "summary": result["summary"],
        "rows": result["rows"],
        "columns": result["columns"],
    }
    ins = await db.predictions.insert_one(record)
    record["id"] = str(ins.inserted_id)
    record.pop("_id", None)
    record.pop("user_id", None)
    return record

@api.post("/predict/sample")
async def predict_sample(user: dict = Depends(get_current_user)):
    df = sample_dataframe()
    result = _run_batch(df)
    record = {
        "user_id": user["_id"],
        "filename": "sample_health_data.csv",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "summary": result["summary"],
        "rows": result["rows"],
        "columns": result["columns"],
    }
    ins = await db.predictions.insert_one(record)
    record["id"] = str(ins.inserted_id)
    record.pop("_id", None)
    record.pop("user_id", None)
    return record

class QuantumSimIn(BaseModel):
    thetas: List[float] = Field(min_length=8, max_length=8)

@api.post("/quantum/simulate")
async def quantum_simulate(body: QuantumSimIn):
    thetas = np.array(body.thetas, dtype=float)
    sim = simulate_4qubit_vqc(thetas)
    return {
        "thetas": body.thetas,
        "qubit_probs": sim["qubit_probs"],
        "state_probs": sim["state_probs"],
        "entanglement_entropy": sim["entanglement_entropy"],
    }

class ManualPatientIn(BaseModel):
    run_id: Optional[str] = None
    patient_id: Optional[str] = None
    age: Optional[float] = None
    glucose: Optional[float] = None
    blood_pressure: Optional[float] = None
    bmi: Optional[float] = None
    cholesterol: Optional[float] = None
    insulin: Optional[float] = None
    heart_rate: Optional[float] = None
    smoke: Optional[float] = None

def _recompute_summary(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    diab = [r["diabetes_risk"] for r in rows]
    cardio = [r["cardio_risk"] for r in rows]
    return {
        "total_patients": len(rows),
        "high_diabetes_risk": sum(1 for x in diab if x >= 70),
        "high_cardio_risk": sum(1 for x in cardio if x >= 70),
        "avg_diabetes_risk": round(float(np.mean(diab)) if diab else 0.0, 2),
        "avg_cardio_risk": round(float(np.mean(cardio)) if cardio else 0.0, 2),
        "avg_quantum_confidence": round(
            float(np.mean([r["quantum_confidence"] for r in rows])) if rows else 0.0, 2
        ),
    }

@api.post("/predict/manual")
async def predict_manual(body: ManualPatientIn, user: dict = Depends(get_current_user)):
    row_data = body.model_dump()
    row_data.pop("run_id", None)
    pid_hint = row_data.pop("patient_id", None) or None

    df = pd.DataFrame([row_data])
    result = _run_batch(df)
    new_row = result["rows"][0]

    # Attach a real patient id
    if body.run_id:
        try:
            oid = ObjectId(body.run_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid run_id")
        existing = await db.predictions.find_one({"_id": oid, "user_id": user["_id"]})
        if not existing:
            raise HTTPException(status_code=404, detail="Run not found")
        rows = existing.get("rows", [])
        # Ensure unique patient_id
        pid = pid_hint or f"P{len(rows)+1:04d}"
        taken = {r.get("patient_id") for r in rows}
        base = pid
        n = 1
        while pid in taken:
            n += 1
            pid = f"{base}-{n}"
        new_row["patient_id"] = pid
        rows.append(new_row)
        summary = _recompute_summary(rows)
        await db.predictions.update_one(
            {"_id": oid},
            {"$set": {"rows": rows, "summary": summary}},
        )
        return {
            "id": str(oid),
            "filename": existing.get("filename"),
            "created_at": existing.get("created_at"),
            "summary": summary,
            "rows": rows,
            "columns": existing.get("columns", []),
            "added_row": new_row,
        }

    # No run_id — create a fresh single-patient run
    pid = pid_hint or "P0001"
    new_row["patient_id"] = pid
    summary = _recompute_summary([new_row])
    record = {
        "user_id": user["_id"],
        "filename": "manual_entry.csv",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "summary": summary,
        "rows": [new_row],
        "columns": result["columns"],
    }
    ins = await db.predictions.insert_one(record)
    record["id"] = str(ins.inserted_id)
    record.pop("_id", None)
    record.pop("user_id", None)
    record["added_row"] = new_row
    return record

@api.get("/history")
async def history(user: dict = Depends(get_current_user)):
    cursor = db.predictions.find({"user_id": user["_id"]}).sort("created_at", -1).limit(50)
    docs = []
    async for d in cursor:
        docs.append({
            "id": str(d["_id"]),
            "filename": d.get("filename"),
            "created_at": d.get("created_at"),
            "summary": d.get("summary"),
        })
    return docs

@api.get("/history/{run_id}")
async def history_detail(run_id: str, user: dict = Depends(get_current_user)):
    try:
        oid = ObjectId(run_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid id")
    d = await db.predictions.find_one({"_id": oid, "user_id": user["_id"]})
    if not d:
        raise HTTPException(status_code=404, detail="Not found")
    return {
        "id": str(d["_id"]),
        "filename": d.get("filename"),
        "created_at": d.get("created_at"),
        "summary": d.get("summary"),
        "rows": d.get("rows", []),
        "columns": d.get("columns", []),
    }

@api.delete("/history/{run_id}")
async def history_delete(run_id: str, user: dict = Depends(get_current_user)):
    try:
        oid = ObjectId(run_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid id")
    r = await db.predictions.delete_one({"_id": oid, "user_id": user["_id"]})
    return {"deleted": r.deleted_count}

@api.get("/sample-csv-info")
async def sample_csv_info():
    return {
        "columns": REQUIRED_COLS,
        "ranges": FEATURE_RANGES,
        "qubit_mapping": FEATURE_MAP,
    }

# ---- Row edit / delete on a stored run ------------------------------------
class RowEditIn(BaseModel):
    patient_id: Optional[str] = None
    age: Optional[float] = None
    glucose: Optional[float] = None
    blood_pressure: Optional[float] = None
    bmi: Optional[float] = None
    cholesterol: Optional[float] = None
    insulin: Optional[float] = None
    heart_rate: Optional[float] = None
    smoke: Optional[float] = None

async def _get_owned_run(run_id: str, user: dict):
    try:
        oid = ObjectId(run_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid run_id")
    doc = await db.predictions.find_one({"_id": oid, "user_id": user["_id"]})
    if not doc:
        raise HTTPException(status_code=404, detail="Run not found")
    return oid, doc

@api.patch("/predict/{run_id}/rows/{patient_id}")
async def edit_row(run_id: str, patient_id: str, body: RowEditIn,
                   user: dict = Depends(get_current_user)):
    oid, doc = await _get_owned_run(run_id, user)
    rows = doc.get("rows", [])
    idx = next((i for i, r in enumerate(rows) if r.get("patient_id") == patient_id), -1)
    if idx < 0:
        raise HTTPException(status_code=404, detail="Row not found")

    updates = body.model_dump(exclude_none=True)
    new_pid = updates.pop("patient_id", None) or rows[idx]["patient_id"]

    # Build the merged input for re-scoring
    merged = {k: rows[idx].get(k) for k in FEATURE_RANGES.keys()}
    merged.update({k: v for k, v in updates.items() if k in FEATURE_RANGES})

    # Re-run VQC on the merged row
    df = pd.DataFrame([merged])
    result = _run_batch(df)
    new_row = result["rows"][0]

    # Enforce unique patient_id on rename
    if new_pid != rows[idx]["patient_id"]:
        taken = {r.get("patient_id") for i, r in enumerate(rows) if i != idx}
        base = new_pid
        n = 1
        while new_pid in taken:
            n += 1
            new_pid = f"{base}-{n}"
    new_row["patient_id"] = new_pid

    rows[idx] = new_row
    summary = _recompute_summary(rows)
    await db.predictions.update_one({"_id": oid}, {"$set": {"rows": rows, "summary": summary}})
    return {
        "id": str(oid),
        "filename": doc.get("filename"),
        "created_at": doc.get("created_at"),
        "summary": summary,
        "rows": rows,
        "columns": doc.get("columns", []),
        "updated_row": new_row,
    }

@api.delete("/predict/{run_id}/rows/{patient_id}")
async def delete_row(run_id: str, patient_id: str,
                     user: dict = Depends(get_current_user)):
    oid, doc = await _get_owned_run(run_id, user)
    rows = doc.get("rows", [])
    before = len(rows)
    rows = [r for r in rows if r.get("patient_id") != patient_id]
    if len(rows) == before:
        raise HTTPException(status_code=404, detail="Row not found")
    summary = _recompute_summary(rows)
    await db.predictions.update_one({"_id": oid}, {"$set": {"rows": rows, "summary": summary}})
    return {
        "id": str(oid),
        "filename": doc.get("filename"),
        "created_at": doc.get("created_at"),
        "summary": summary,
        "rows": rows,
        "columns": doc.get("columns", []),
        "deleted_patient_id": patient_id,
    }

# ---- Voice mode (Whisper STT + OpenAI TTS via Emergent Universal Key) -----
def _clean_for_tts(text: str) -> str:
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"`{1,3}[^`]*`{1,3}", "", text)
    text = re.sub(r"[\*_#>~|`]", "", text)
    text = re.sub(r"[\u2028\u2029]", " ", text)
    # Emoji rough strip (BMP + supplementary planes)
    text = re.sub(r"[\U0001F000-\U0001FFFF\U00002600-\U000027BF]", "", text)
    return re.sub(r"\s+", " ", text).strip()

@api.post("/voice/transcribe")
async def voice_transcribe(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM key not configured")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty audio")
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio too large (>25MB)")
    # Whisper needs a file-like object with a filename
    suffix = ".webm"
    fname = (file.filename or "").lower()
    for ext in (".webm", ".mp3", ".wav", ".m4a", ".mp4", ".mpeg", ".mpga"):
        if fname.endswith(ext):
            suffix = ext
            break
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(data)
            tmp_path = tmp.name
        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        with open(tmp_path, "rb") as f:
            resp = await stt.transcribe(file=f, model="whisper-1", response_format="json")
        text = getattr(resp, "text", None) or (resp.get("text") if isinstance(resp, dict) else "")
        return {"text": text or ""}
    except Exception as e:
        logger.exception("transcribe failed")
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)[:180]}")
    finally:
        try:
            os.unlink(tmp_path)  # type: ignore
        except Exception:
            pass

class SpeakIn(BaseModel):
    text: str
    voice: Optional[str] = "coral"

@api.post("/voice/speak")
async def voice_speak(body: SpeakIn, user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM key not configured")
    text = _clean_for_tts(body.text or "")
    if not text:
        raise HTTPException(status_code=400, detail="Empty text")
    if len(text) > 4000:
        text = text[:4000]
    try:
        tts = OpenAITextToSpeech(api_key=EMERGENT_LLM_KEY)
        audio = await tts.generate_speech(
            text=text,
            model="tts-1",
            voice=body.voice or "coral",
            response_format="mp3",
        )
        return Response(content=audio, media_type="audio/mpeg",
                        headers={"Cache-Control": "no-store"})
    except Exception as e:
        logger.exception("tts failed")
        raise HTTPException(status_code=500, detail=f"Speech generation failed: {str(e)[:180]}")

# ---- Health Chatbot (Claude Sonnet 4.6 via Emergent Universal Key) --------
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

SYSTEM_BASE = (
    "You are Dr. Pulse, an approachable clinical AI assistant embedded in the QuantumPulse Health app. "
    "Your job is to help general-public users read their prediction report — a CSV of patients scored for "
    "diabetes and cardiovascular risk by a simulated 4-qubit variational quantum classifier. "
    "Be warm, plain-spoken, and evidence-informed. Explain medical terms simply (e.g. 'BMI over 30 means obese, "
    "which raises diabetes risk'). Reference specific patients by ID when the user asks. Use short paragraphs, "
    "bullet lists when helpful, and end long answers with a one-line reminder that this app is educational and "
    "not a medical device. Never invent data that isn't in the provided report. If asked something outside health, "
    "steer the user back gently."
)

class ChatMessage(BaseModel):
    role: str  # 'user' | 'assistant'
    content: str

class ChatIn(BaseModel):
    messages: List[ChatMessage] = Field(default_factory=list)
    session_id: Optional[str] = None
    report: Optional[Dict[str, Any]] = None  # {summary, rows[], filename}

def _build_report_context(report: Optional[Dict[str, Any]]) -> str:
    if not report or not report.get("rows"):
        return "\n\nNo prediction report is loaded yet. If the user asks about their data, kindly ask them to first upload a CSV or click 'Try demo dataset' on the Predictions tab."
    rows = report["rows"][:50]  # cap tokens
    summ = report.get("summary", {})
    lines = [
        f"\n\nA prediction report is loaded (file: {report.get('filename', 'unknown')}).",
        f"Summary: {summ}",
        "First up to 50 patient rows (JSON, one per line):",
    ]
    for r in rows:
        slim = {
            "id": r.get("patient_id"),
            "age": r.get("age"),
            "glucose": r.get("glucose"),
            "bp": r.get("blood_pressure"),
            "bmi": r.get("bmi"),
            "chol": r.get("cholesterol"),
            "insulin": r.get("insulin"),
            "hr": r.get("heart_rate"),
            "smoke": r.get("smoke"),
            "diabetes_risk_pct": r.get("diabetes_risk"),
            "cardio_risk_pct": r.get("cardio_risk"),
            "confidence_pct": r.get("quantum_confidence"),
            "d_level": r.get("diabetes_level"),
            "c_level": r.get("cardio_level"),
        }
        lines.append(str(slim))
    return "\n".join(lines)

def _build_history_prefix(messages: List[ChatMessage]) -> str:
    if len(messages) <= 1:
        return ""
    prior = messages[:-1]
    out = ["\n\nPrior conversation (for continuity — do not repeat verbatim):"]
    for m in prior[-10:]:
        role = "User" if m.role == "user" else "You (Dr. Pulse)"
        out.append(f"{role}: {m.content}")
    return "\n".join(out)

@api.post("/chat/stream")
async def chat_stream(body: ChatIn, user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM key not configured")
    if not body.messages or body.messages[-1].role != "user":
        raise HTTPException(status_code=400, detail="Last message must be from user")

    system = SYSTEM_BASE + _build_report_context(body.report) + _build_history_prefix(body.messages)
    session_id = f"user-{user['_id']}-{body.session_id or 'default'}"
    last = body.messages[-1].content

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=system,
    ).with_model("anthropic", "claude-sonnet-4-6")

    async def gen():
        try:
            async for ev in chat.stream_message(UserMessage(text=last)):
                if isinstance(ev, TextDelta):
                    # SSE line — replace newlines with a token to preserve them on the wire
                    chunk = ev.content.replace("\n", "\u2028")
                    yield f"data: {chunk}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            yield "data: [DONE]\n\n"
        except Exception as e:
            logger.exception("chat stream error")
            yield f"event: error\ndata: {str(e)[:200]}\n\n"

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )

# ---- Startup --------------------------------------------------------------
async def seed_admin():
    email = os.environ.get("ADMIN_EMAIL", "admin@quantumpulse.health")
    password = os.environ.get("ADMIN_PASSWORD", "Admin123!")
    existing = await db.users.find_one({"email": email})
    if existing is None:
        await db.users.insert_one({
            "email": email,
            "password_hash": hash_password(password),
            "name": "Admin",
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded admin user")
    elif not verify_password(password, existing["password_hash"]):
        await db.users.update_one({"email": email},
                                  {"$set": {"password_hash": hash_password(password)}})
        logger.info("Admin password refreshed")

@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.predictions.create_index("user_id")
    await seed_admin()

@app.on_event("shutdown")
async def on_shutdown():
    client.close()

# ---- CORS -----------------------------------------------------------------
frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
allowed_origins = [frontend_url, "http://localhost:3000"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api)
