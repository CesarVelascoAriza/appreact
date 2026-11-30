import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard";

async function HomeContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <Dashboard module="inicio" error={error} />;
}

export default function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<main className="loading">Cargando...</main>}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}
