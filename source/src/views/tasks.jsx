import { useState } from "preact/hooks";
import { useStore, db, S, isManager } from "../lib/store.js";
import { fmtDate, fmtDateShort, todayIso, addDaysIso, byName, byNumberDesc } from "../lib/format.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Chip, ConfirmButton, Seg, Avatar, PhaseChip, cx, Empty } from "../components/ui.jsx";

const PRI = { high: ["High", "bad"], normal: ["Normal", ""], low: ["Low", ""] };

function TaskRow({ t, showProject }) {
  const { X } = useStore();
  const late = t.status !== "done" && t.due_date && t.due_date < todayIso();
  const toggle = () => db.update("tasks", t.id, { status: t.status === "done" ? "todo" : "done", done_at: t.status === "done" ? null : new Date().toISOString() });
  const [edit, setEdit] = useState(false);
  return (
    <li class={cx("task", t.status === "done" && "done")}>
      <input type="checkbox" class="task-check" checked={t.status === "done"} onChange={toggle} aria-label={`Mark "${t.title}" ${t.status === "done" ? "not done" : "done"}`} />
      <button type="button" class="task-main" onClick={() => setEdit(true)}>
        <b>{t.title}</b>
        <small>{[showProject && (X.project[t.project_id]?.name || "General"), X.phase[t.phase_id]?.name, t.status === "doing" && "In progress"].filter(Boolean).join(" · ")}</small>
      </button>
      <span class="task-side">
        {t.priority === "high" && <Chip tone="bad" plain>High</Chip>}
        {t.due_date && <span class={cx("mono small", late && "neg")}>{late ? "Overdue · " : ""}{fmtDateShort(t.due_date)}</span>}
        {t.assignee_id && <Avatar name={X.member[t.assignee_id]?.name} size="sm" />}
      </span>
      {edit && <TaskEditor task={t} onClose={() => setEdit(false)} />}
    </li>
  );
}

export function TaskEditor({ task, preset, onClose }) {
  const { data, X } = useStore();
  const [f, setF] = useState(() => task ? { ...task } : { title: "", notes: "", project_id: "", phase_id: "", assignee_id: S.me?.id || "", due_date: addDaysIso(todayIso(), 7), status: "todo", priority: "normal", ...(preset || {}) });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v, ...(k === "project_id" ? { phase_id: "" } : {}) }));
  const phases = X.phasesOf[f.project_id] || [];
  const save = async () => {
    if (!f.title.trim()) return setErr("Describe the task.");
    const row = { title: f.title.trim(), notes: f.notes || null, project_id: f.project_id || null, phase_id: f.phase_id || null, assignee_id: f.assignee_id || null, due_date: f.due_date || null, status: f.status, priority: f.priority, done_at: f.status === "done" ? (task?.done_at || new Date().toISOString()) : null };
    const ok = task ? await db.update("tasks", task.id, row, "Task saved") : await db.insert("tasks", { ...row, created_by: S.me?.id || null }, "Task added");
    if (ok) onClose();
  };
  return (
    <Modal title={task ? "Edit task" : "New task"} onClose={onClose} size="narrow"
      footer={<>{task ? <ConfirmButton onConfirm={async () => { if (await db.remove("tasks", task.id, "Task deleted")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Task" id="tk-t" wide><Input id="tk-t" value={f.title} onValue={v => set("title", v)} /></Field>
        <Field label="Project" id="tk-p"><Select id="tk-p" value={f.project_id || ""} onValue={v => set("project_id", v)} placeholder="General (no project)" options={data.projects.filter(p => p.status !== "cancelled").sort(byNumberDesc).map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}`])} /></Field>
        <Field label="Phase" id="tk-ph"><Select id="tk-ph" value={f.phase_id || ""} onValue={v => set("phase_id", v)} placeholder="Any" options={phases.map(x => [x.id, x.name])} disabled={!phases.length} /></Field>
        <Field label="Assigned to" id="tk-a"><Select id="tk-a" value={f.assignee_id || ""} onValue={v => set("assignee_id", v)} placeholder="Nobody" options={data.members.filter(m => m.active !== false).sort(byName).map(m => [m.id, m.name])} /></Field>
        <Field label="Due" id="tk-d"><Input id="tk-d" type="date" value={f.due_date || ""} onValue={v => set("due_date", v)} /></Field>
        <Field label="Status" id="tk-s"><Select id="tk-s" value={f.status} onValue={v => set("status", v)} options={[["todo", "To do"], ["doing", "In progress"], ["done", "Done"]]} /></Field>
        <Field label="Priority" id="tk-pr"><Select id="tk-pr" value={f.priority} onValue={v => set("priority", v)} options={[["high", "High"], ["normal", "Normal"], ["low", "Low"]]} /></Field>
        <Field label="Notes" id="tk-n" wide><Textarea id="tk-n" rows={3} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

export function ProjectTasks({ p }) {
  const { data, X } = useStore();
  const [add, setAdd] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const phases = X.phasesOf[p.id] || [];
  const tasks = data.tasks.filter(t => t.project_id === p.id && (showDone || t.status !== "done"));
  const groups = [...phases.map(f => ({ f, list: tasks.filter(t => t.phase_id === f.id) })), { f: null, list: tasks.filter(t => !t.phase_id || !X.phase[t.phase_id]) }];
  return (
    <>
      <div class="toolbar"><Button kind="primary" onClick={() => setAdd({ project_id: p.id })}>Add task</Button><label class="check"><input type="checkbox" checked={showDone} onChange={e => setShowDone(e.currentTarget.checked)} /> Show done</label></div>
      {groups.filter(g => g.list.length || (g.f && X.flow[g.f.id]?.state === "open")).map(g => (
        <Panel title={g.f ? g.f.name : "Not tied to a phase"} flush actions={<>{g.f && <PhaseChip state={X.flow[g.f.id]?.state} />}<Button size="small" kind="ghost" onClick={() => setAdd({ project_id: p.id, phase_id: g.f?.id || "" })}>+ Task</Button></>}>
          {g.list.length ? <ul class="tasks">{g.list.sort((a, b) => String(a.due_date || "9").localeCompare(String(b.due_date || "9"))).map(t => <TaskRow t={t} />)}</ul> : <p class="note">No open tasks.</p>}
        </Panel>
      ))}
      {!tasks.length && <Empty title="No tasks yet">Break each phase into tasks with owners and due dates. Overdue tasks show up on everyone's home page.</Empty>}
      {add && <TaskEditor preset={add} onClose={() => setAdd(null)} />}
    </>
  );
}

export function Tasks() {
  const { data } = useStore();
  const m = isManager();
  const [view, setView] = useState("mine");
  const [add, setAdd] = useState(false);
  const t = todayIso(), week = addDaysIso(t, 7);
  const list = data.tasks.filter(x => x.status !== "done" && (view === "all" || (view === "mine" ? x.assignee_id === S.me?.id : view === "late" ? x.due_date && x.due_date < t : x.created_by === S.me?.id)));
  const groups = [["Overdue", x => x.due_date && x.due_date < t], ["Today", x => x.due_date === t], ["This week", x => x.due_date > t && x.due_date <= week], ["Later", x => x.due_date > week], ["No due date", x => !x.due_date]];
  return (
    <>
      <PageHead title="Tasks" actions={<Button kind="primary" onClick={() => setAdd(true)}>New task</Button>} />
      <div class="toolbar"><Seg label="Show" value={view} onChange={setView} options={[["mine", "Assigned to me"], ["created", "Created by me"], ["late", "Overdue"], ...(m ? [["all", "Everyone's"]] : [])]} /></div>
      {list.length ? groups.map(([label, fn]) => { const g = list.filter(fn); return g.length ? <Panel title={`${label} (${g.length})`} flush><ul class="tasks">{g.sort((a, b) => String(a.due_date || "").localeCompare(String(b.due_date || ""))).map(x => <TaskRow t={x} showProject />)}</ul></Panel> : null; })
        : <Empty title="Nothing to do here">{view === "mine" ? "No open tasks are assigned to you." : "No open tasks."}</Empty>}
      {add && <TaskEditor onClose={() => setAdd(false)} />}
    </>
  );
}
