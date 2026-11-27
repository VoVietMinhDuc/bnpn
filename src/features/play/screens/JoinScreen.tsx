import { noOrphan } from "@/lib/text";
import { useState, type FormEvent } from "react";
import { Button } from "@/shared/components/Button";
import { Logo } from "@/shared/components/Logo";
import { TitleWordmark } from "@/shared/components/TitleWordmark";
import { Mascot } from "@/shared/components/Mascot";
import { STUDY_YEARS, isStudyYear, type StudyYear } from "@/lib/studyYear";
import { SCHOOLS, type PlayerSession } from "../session";

const inputClass =
  "w-full rounded-xl border-2 border-ink bg-paper px-4 py-3 text-ink placeholder:text-ink/40 focus:outline-none focus:ring-4 focus:ring-sun";

export function JoinScreen({ session }: { session: PlayerSession }) {
  // Điền sẵn thông tin đã nhập lần trước trên máy này (vd. vừa thoát phòng để sửa chỗ nhập sai)
  const last = session.lastJoin;
  const [name, setName] = useState(last?.name ?? "");
  const [school, setSchool] = useState(last && (SCHOOLS as readonly string[]).includes(last.school) ? last.school : "");
  const lastYear = last?.studyYear;
  const [studyYear, setStudyYear] = useState<StudyYear | "">(isStudyYear(lastYear) ? lastYear : "");
  const [contact, setContact] = useState(last?.contact ?? "");
  const [roomCode, setRoomCode] = useState(last?.roomCode ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = name.trim().length > 0 && school !== "" && studyYear !== "" && contact.trim().length >= 3 && roomCode.trim().length >= 4;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return; // ready đã gồm studyYear !== "" (TS tự thu hẹp kiểu)
    setBusy(true);
    setError(null);
    const err = await session.join(name, school, studyYear, contact, roomCode);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <main className="min-h-screen-safe px-safe py-safe mx-auto flex w-full max-w-md flex-col justify-center gap-6">
      <header className="flex flex-col items-center gap-3 text-center">
        <div className="flex items-center justify-center gap-2">
          <Logo className="w-40 max-w-[50vw]" />
          <Mascot pose="wave" label="Đo Đỏ vẫy tay chào" className="w-28 max-w-[30vw]" />
        </div>
        <h1 className="leading-none">
          <TitleWordmark className="h-auto w-72 max-w-[80vw]" />
        </h1>
        <p className="-rotate-2 rounded-md bg-sun px-3 py-1 font-hand text-xl text-brand">{noOrphan("chấp nhận draft, dám apply!")}</p>
      </header>

      {session.notice && (
        <p role="alert" className="rounded-2xl border-2 border-ink bg-sun px-4 py-3 font-bold text-ink shadow-sticker">
          {noOrphan(session.notice)}
        </p>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-3xl border-2 border-ink bg-paper/10 p-4 backdrop-blur-sm">
        <label className="flex flex-col gap-1.5">
          <span className="font-bold">Mã phòng</span>
          <input
            className={`${inputClass} text-center font-display text-2xl tracking-[0.4em]`}
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.replace(/\s/g, "").toUpperCase())}
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            placeholder="••••"
            enterKeyHint="next"
            aria-describedby="room-code-hint"
          />
          <span id="room-code-hint" className="text-sm opacity-80">
            {noOrphan("Nhận mã tại quầy check-in khi xuất trình Thẻ Bản Lĩnh.")}
          </span>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-bold">Họ và tên</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} placeholder="Nguyễn Văn A" enterKeyHint="next" />
        </label>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 font-bold">Trường</legend>
          <div className="grid grid-cols-3 gap-2">
            {SCHOOLS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={school === s}
                onClick={() => setSchool(s)}
                className={`min-h-12 rounded-xl border-2 border-ink px-1 text-[clamp(0.8rem,3.6vw,1rem)] font-bold transition-colors ${
                  school === s ? "bg-sun text-ink shadow-sticker" : "bg-paper text-ink/70"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 font-bold">{noOrphan("Bạn là sinh viên năm mấy?")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {STUDY_YEARS.map((y) => (
              <button
                key={y.value}
                type="button"
                aria-pressed={studyYear === y.value}
                onClick={() => setStudyYear(y.value)}
                className={`min-h-12 rounded-xl border-2 border-ink px-1 text-[clamp(0.8rem,3.6vw,1rem)] font-bold transition-colors ${
                  studyYear === y.value ? "bg-sun text-ink shadow-sticker" : "bg-paper text-ink/70"
                }`}
              >
                {y.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1.5">
          <span className="font-bold">SĐT hoặc MSSV</span>
          <input className={inputClass} value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" maxLength={30} placeholder="0912 345 678" enterKeyHint="go" />
          <span className="text-sm opacity-80">{noOrphan("Đổi máy hoặc lỡ tắt trình duyệt? Nhập lại đúng số này để chơi tiếp.")}</span>
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-sun px-3 py-2 font-bold text-ink">
            {error}
          </p>
        )}

        <Button type="submit" disabled={!ready || busy} className="w-full text-xl">
          {busy ? "Đang vào phòng…" : "Vào phòng"}
        </Button>
      </form>
    </main>
  );
}
