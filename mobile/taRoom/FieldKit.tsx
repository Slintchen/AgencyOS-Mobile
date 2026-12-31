import { useState } from "react";
import { BookOpen, ChevronDown, Dices, Download, Settings2 } from "lucide-react";
import { dateTime, missionStates, missionTypes } from "@web/api";
import { useCompany } from "@web/Company";
import { qualityNames } from "@web/RollResult";
import { useTerminology } from "@web/Terminology";
import { useResource } from "@web/useResource";

type KitProps = {
  role: "host" | "player" | "observer";
  mission: { code: string; type: string; status: string; scheduledAt?: string; summary?: string };
  participants: { id: string; displayName: string }[];
  chaos?: number;
  qa?: Record<string, number> | null;
  unlimited: boolean;
  onRoll?: () => void;
  onChaos?: () => void;
  onRules: () => void;
  onExport: () => void;
};

type Card = {
  name?: string;
  codename?: string;
  abilities?: {
    id: string;
    name: string;
    quality: string;
    trigger?: string;
    onSuccess?: string;
    onFailure?: string;
    extraCondition?: string;
    extraEffect?: string;
    practiced?: boolean;
    question?: string;
    answers?: { text: string; progress: number; capacity: number }[];
  }[];
};

function AgentCard({ qa, unlimited }: Pick<KitProps, "qa" | "unlimited">) {
  const { data, error, loading, reload } = useResource<Card>("/ta/characters/me");
  const { label } = useTerminology();
  if (loading) return <p role="status">正在读取特工档案…</p>;
  if (error || !data)
    return (
      <p role="alert">
        {error || "暂时无法读取角色卡"}{" "}
        <button type="button" onClick={reload}>
          重试
        </button>
      </p>
    );
  return (
    <>
      <strong>{[data.codename, data.name].filter(Boolean).join(" · ") || "我的特工档案"}</strong>
      {unlimited ? (
        <p>演示 QA</p>
      ) : qa && (
        <details>
          <summary>剩余 QA</summary>
          <dl className="ta-kit-qa">
            {Object.entries(qualityNames).map(([key, name]) => (
              <div key={key}>
                <dt>{name}</dt>
                <dd>{qa[key] ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {!data.abilities?.length && <p>角色卡还没有异常能力。</p>}
      {data.abilities?.map((a, index) => (
        <details key={`${a.id}:${index}`}>
          <summary>
            {a.name ? label(a.name, "ability.") : "未命名能力"}
            <small>
              {qualityNames[a.quality] || "待填写素质"}
              {unlimited ? " · 演示 QA" : qa?.[a.quality] != null ? ` · QA ${qa[a.quality]}` : ""}
              {a.practiced && " · 已练习"}
            </small>
          </summary>
          <p>
            <b>触发 / 代价</b> {a.trigger || "未填写"}
          </p>
          {a.onSuccess && (
            <p>
              <b>成功</b> {a.onSuccess}
            </p>
          )}
          {a.onFailure && (
            <p>
              <b>失败</b> {a.onFailure}
            </p>
          )}
          {(a.extraCondition || a.extraEffect) && (
            <p>
              <b>{a.extraCondition || "额外效果"}</b> {a.extraEffect}
            </p>
          )}
          {a.question && (
            <p>
              <b>能力问题</b> {a.question}
            </p>
          )}
          {a.answers?.map((answer, i) => (
            <p key={i}>
              {answer.text || "未填写答案"} <small>进度 {answer.progress} / {answer.capacity}</small>
            </p>
          ))}
        </details>
      ))}
    </>
  );
}

export function FieldKit(props: KitProps) {
  const [open, setOpen] = useState(false);
  const company = useCompany();
  const { mission, participants } = props;
  const title = { player: "角色卡", host: "主持", observer: "简报" }[props.role];
  return (
    <>
      <button
        type="button"
        className="ta-kit-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {title}
        <ChevronDown size={16} />
      </button>
      {open && (
        <section className="ta-kit" aria-label={`外勤${title}`}>
          <div className="ta-kit-actions">
            {props.onRoll && (
              <button type="button" onClick={props.onRoll}>
                <Dices size={16} />
                掷骰
              </button>
            )}
            {props.onChaos && (
              <button type="button" onClick={props.onChaos}>
                <Settings2 size={16} />
                调整混沌池
              </button>
            )}
            <button type="button" onClick={props.onRules}>
              <BookOpen size={16} />
              规则速查
            </button>
            <button type="button" onClick={props.onExport}>
              <Download size={16} />
              导出
            </button>
          </div>
          {props.role === "player" ? (
            <AgentCard qa={props.qa} unlimited={props.unlimited} />
          ) : (
            <strong>当前混沌池 · {props.chaos ?? 0}</strong>
          )}
          <p className="ta-kit-mission">
            {[company?.name, mission.code, missionTypes[mission.type], missionStates[mission.status]]
              .filter(Boolean)
              .join(" · ")}
            {mission.scheduledAt && (
              <time dateTime={mission.scheduledAt}>{dateTime(mission.scheduledAt)}</time>
            )}
          </p>
          <details>
            <summary>外勤小组 · {participants.length} 人</summary>
            <ul className="ta-kit-roster">
              {participants.map((p) => (
                <li key={p.id}>{p.displayName}</li>
              ))}
            </ul>
          </details>
          {mission.summary && (
            <p>
              <b>任务简报</b> {mission.summary}
            </p>
          )}
        </section>
      )}
    </>
  );
}
