import { useState } from "react";
import Header from "@/components/Header";
import ChatBot from "@/components/ChatBot";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import PredictionsTab from "@/pages/tabs/PredictionsTab";
import ManualEntrySection from "@/pages/tabs/ManualEntrySection";
import PatientDetailSection from "@/pages/tabs/PatientDetailSection";
import GraphsTab from "@/pages/tabs/GraphsTab";
import QuantumCircuitTab from "@/pages/tabs/QuantumCircuitTab";
import HistoryTab from "@/pages/tabs/HistoryTab";
import { ClipboardList, LineChart, Atom, History } from "lucide-react";

export default function Dashboard() {
  const [tab, setTab] = useState("predictions");
  const [result, setResult] = useState(null);
  const [historyKey, setHistoryKey] = useState(0);

  const setResultAndRefresh = (r) => {
    setResult(r);
    setHistoryKey((k) => k + 1);
  };

  const tabsNav = (desktop = true) => (
    <Tabs value={tab} onValueChange={setTab} className="w-auto">
      <TabsList className="bg-slate-100/70 dark:bg-slate-800/60 rounded-full">
        <TabsTrigger data-testid={desktop ? "tab-predictions" : "tab-predictions-mobile"} value="predictions" className="tab-underline rounded-full">
          <ClipboardList className="w-3.5 h-3.5 mr-1.5" /> Predictions
        </TabsTrigger>
        <TabsTrigger data-testid={desktop ? "tab-graphs" : "tab-graphs-mobile"} value="graphs" className="tab-underline rounded-full">
          <LineChart className="w-3.5 h-3.5 mr-1.5" /> Graphs
        </TabsTrigger>
        <TabsTrigger data-testid={desktop ? "tab-quantum-circuit" : "tab-quantum-circuit-mobile"} value="quantum" className="tab-underline rounded-full">
          <Atom className="w-3.5 h-3.5 mr-1.5" /> Quantum Circuit
        </TabsTrigger>
        <TabsTrigger data-testid={desktop ? "tab-history" : "tab-history-mobile"} value="history" className="tab-underline rounded-full">
          <History className="w-3.5 h-3.5 mr-1.5" /> History
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );

  return (
    <div className="min-h-screen clinical-grid pb-20">
      <Header tabs={tabsNav(true)} />
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-24 left-10 w-80 h-80 rounded-full bg-cyan-400/8 blur-3xl" />
        <div className="absolute bottom-10 right-10 w-96 h-96 rounded-full bg-sky-400/8 blur-3xl" />
      </div>

      <main className="relative max-w-[1400px] mx-auto px-6 pt-28">
        <div className="md:hidden mb-4">{tabsNav(false)}</div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsContent value="predictions" className="fade-up" forceMount hidden={tab !== "predictions"}>
            <PredictionsTab result={result} setResult={setResultAndRefresh} />
            <ManualEntrySection result={result} setResult={setResultAndRefresh} />
            <PatientDetailSection result={result} visible={tab === "predictions"} />
          </TabsContent>
          <TabsContent value="graphs" className="fade-up" forceMount hidden={tab !== "graphs"}>
            <GraphsTab result={result} visible={tab === "graphs"} />
          </TabsContent>
          <TabsContent value="quantum" className="fade-up" forceMount hidden={tab !== "quantum"}>
            <QuantumCircuitTab result={result} />
          </TabsContent>
          <TabsContent value="history" className="fade-up" forceMount hidden={tab !== "history"}>
            <HistoryTab setResult={(r) => { setResult(r); setTab("predictions"); }} refreshKey={historyKey} />
          </TabsContent>
        </Tabs>
      </main>

      <ChatBot report={result} />
    </div>
  );
}
