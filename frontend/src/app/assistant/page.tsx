"use client";

import { useEffect } from "react";
import { AppShell } from "@/components/app-shell";

const CHATBOT_PARAMS = new URLSearchParams({
  title: "AI Support Assistant",
  subtitle: "Online • Typically replies instantly",
  welcome: "Hi there! 👋 Welcome to our support chat. How can I help you today?",
});

const CHATBOT_IFRAME_SRC = `https://chat-bot-chi-fawn.vercel.app/embed?${CHATBOT_PARAMS.toString()}`;

export default function AssistantPage() {
  useEffect(() => {
    const hideWidget = () => {
      const widgetRoot = document.getElementById("customer-chatbot-widget-root");
      if (widgetRoot) widgetRoot.style.display = "none";
    };
    hideWidget();
    const observer = new MutationObserver(hideWidget);
    observer.observe(document.body, { childList: true });
    return () => {
      observer.disconnect();
      const widgetRoot = document.getElementById("customer-chatbot-widget-root");
      if (widgetRoot) widgetRoot.style.display = "";
    };
  }, []);

  return (
    <AppShell title="AI Support Assistant" description="Online • Typically replies instantly">
      <section className="mx-auto flex h-[calc(100vh-190px)] min-h-[540px] max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[#09090b]">
        <iframe
          src={CHATBOT_IFRAME_SRC}
          title="AI Support Assistant"
          allow="clipboard-write"
          className="h-full w-full border-0"
        />
      </section>
    </AppShell>
  );
}
