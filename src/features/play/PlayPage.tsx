// Màn hình điện thoại người chơi.
// Luồng: join → lobby → countdown → game1 → game2 → game3 → finished (hoặc ended).
// Màn hình được chọn hoàn toàn từ trạng thái server (derivePhase) => F5 / rớt mạng luôn
// quay về đúng chỗ.
//
// /play?preview=<màn hình>: xem trước với dữ liệu giả, không gọi server (thiết kế + test thiết bị).

import { useSearchParams } from "react-router-dom";
import { config } from "@/lib/config";
import { FullScreenMessage } from "@/shared/components/FullScreenMessage";
import { ConnectionBanner } from "./components/ConnectionBanner";
import { Game1Cv } from "./games/Game1Cv";
import { Game2Cards } from "./games/Game2Cards";
import { Game3Chat } from "./games/Game3Chat";
import type { PlayPhase } from "./phase";
import { usePreviewSession } from "./preview";
import { CountdownScreen } from "./screens/CountdownScreen";
import { EndedScreen } from "./screens/EndedScreen";
import { FinishedScreen } from "./screens/FinishedScreen";
import { JoinScreen } from "./screens/JoinScreen";
import { LobbyScreen } from "./screens/LobbyScreen";
import type { PlayerSession } from "./session";
import { usePlayerSession } from "./usePlayerSession";

const PHASES: readonly PlayPhase[] = ["join", "lobby", "countdown", "game1", "game2", "game3", "finished", "ended"];

export default function PlayPage() {
  const [params] = useSearchParams();
  const preview = params.get("preview");
  if (preview && (PHASES as readonly string[]).includes(preview)) return <PreviewPlay phase={preview as PlayPhase} />;
  if (!config.restUrl) {
    return <FullScreenMessage title="Chưa cấu hình máy chủ">Thiếu VITE_SUPABASE_URL trong file .env</FullScreenMessage>;
  }
  return <RealPlay />;
}

function RealPlay() {
  return <PlayScreens session={usePlayerSession()} />;
}

function PreviewPlay({ phase }: { phase: PlayPhase }) {
  return <PlayScreens session={usePreviewSession(phase)} />;
}

function PlayScreens({ session }: { session: PlayerSession }) {
  return (
    <>
      <ConnectionBanner show={session.reconnecting} />
      <Screen session={session} />
    </>
  );
}

function Screen({ session }: { session: PlayerSession }) {
  switch (session.phase) {
    case "loading":
      return <FullScreenMessage title="Đang vào lại phòng…" />;
    case "join":
      return <JoinScreen session={session} />;
    case "lobby":
      return <LobbyScreen session={session} />;
    case "countdown":
      return <CountdownScreen session={session} />;
    case "game1":
    case "game2":
    case "game3":
      // Đề chưa tải xong (mạng chậm) => chờ, hook tự thử lại
      if (!session.content) return <FullScreenMessage title="Đang tải đề…" />;
      if (session.phase === "game1") return <Game1Cv session={session} />;
      if (session.phase === "game2") return <Game2Cards session={session} />;
      return <Game3Chat session={session} />;
    case "finished":
      return <FinishedScreen session={session} />;
    case "ended":
      return <EndedScreen session={session} />;
  }
}
