"use client";

import { PowerBIEmbed } from "powerbi-client-react";
import { models } from "powerbi-client";

type EmbedInfo = { report_id: string; embed_url: string; embed_token: string };

export default function PowerBIEmbedClient({ info }: { info: EmbedInfo }) {
  return <PowerBIEmbed embedConfig={{ type: "report", id: info.report_id, embedUrl: info.embed_url, accessToken: info.embed_token, tokenType: models.TokenType.Embed, settings: { panes: { filters: { visible: false }, pageNavigation: { visible: true } }, background: models.BackgroundType.Transparent } }} cssClassName="h-[560px] w-full" />;
}

