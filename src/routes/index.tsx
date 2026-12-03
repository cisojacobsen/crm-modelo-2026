import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CRM — Modelo CRM 2026" },
      { name: "description", content: "Acesso ao funil comercial do Modelo CRM 2026." },
      { property: "og:title", content: "CRM — Modelo CRM 2026" },
      { property: "og:description", content: "Acesso ao funil comercial do Modelo CRM 2026." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/crm" });
  },
  component: IndexRedirect,
});

function IndexRedirect() {
  return null;
}
