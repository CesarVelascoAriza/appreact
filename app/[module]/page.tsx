import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { modules, type Module } from "@/lib/store";

async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  if (!modules.some((item) => item.id === module && item.id !== "inicio")) notFound();
  return <Dashboard module={module as Module} />;
}

export default function Page({ params }: { params: Promise<{ module: string }> }) {
  return <Suspense fallback={<main className="loading">Cargando...</main>}><ModulePage params={params} /></Suspense>;
}
