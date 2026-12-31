export function transform(id, code) {
  if (id !== "src/Room.tsx") return code;
  const anchor = "{!mobile && <FocusChat open={toggle} />}";
  if (code.split(anchor).length !== 2) {
    throw new Error("[taRoom] src/Room.tsx: expected one FocusChat toolbar anchor");
  }
  return (
    'import { FieldKit } from "@android/taRoom/FieldKit";\n' +
    code.replace(
      anchor,
      `${anchor}
                {mobile && document.documentElement.classList.contains("agency-android") &&
                  user && id && mission?.id === id && (isHost || isParticipant || isObserver) && (
                    <FieldKit
                      role={isHost ? "host" : isParticipant ? "player" : "observer"}
                      mission={mission}
                      participants={room.data?.participants ?? []}
                      chaos={isHost || isObserver ? mission.chaos : undefined}
                      qa={room.data?.qaRemaining}
                      unlimited={room.data?.unlimitedQa === true}
                      onRoll={canInteract && !sending ? () => setRollOpen(true) : undefined}
                      onChaos={isHost && active ? () => setChaosOpen(true) : undefined}
                      onRules={() => setRulesOpen(true)}
                      onExport={() => setExportOpen(true)}
                    />
                  )}`,
    )
  );
}
