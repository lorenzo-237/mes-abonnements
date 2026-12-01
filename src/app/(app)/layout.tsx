import { Suspense } from "react";
import { TabBar, Tabs } from "./TabBar";
import { DemoBanner } from "./DemoBanner";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 pt-6 pb-28">
        <Suspense fallback={null}>
          <DemoBanner />
        </Suspense>
        {children}
      </main>
      {/* Le segment actif n'est pas connu au prérendu des pages /jeux/[id] : barre sans onglet actif en attendant. */}
      <Suspense fallback={<Tabs />}>
        <TabBar />
      </Suspense>
    </>
  );
}
