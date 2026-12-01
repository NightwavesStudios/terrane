import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import {
  CLIMB_STYLE_FAMILIES,
  CLIMB_STYLES,
  DEFAULT_CLIMB_STYLE,
  climbStyleSummary,
  climbSuccessLabel,
  isClimbStyle,
  tripStyle,
} from "../data/climbStyles";
import { getList, getObjective, PEAKS } from "../data/catalogue";
import { dateForPrecision, dateInputForPrecision } from "../lib/progress";
import { useRecord } from "../state/RecordContext";
import type { Objective } from "../types/catalogue";
import type { Peak } from "../types/geography";
import type {
  ClimbStyle,
  DatePrecision,
  PeakOutcome,
  RouteOutcome,
  Trip,
  TripSource,
} from "../types/record";

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function safeReturnTo(value: string | null): string {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value;
  return "/progress";
}

interface FormProps {
  editing?: Trip;
  initialPeak?: string;
  initialObjective?: string;
  mode: TripSource;
  listPeaks: Peak[];
  listObjectives: Objective[];
  routeList: boolean;
  returnTo: string;
}

interface DraftCustomClimb {
  name: string;
  area: string;
}

function LogForm({
  editing,
  initialPeak,
  initialObjective,
  mode,
  listPeaks,
  listObjectives,
  routeList,
  returnTo,
}: FormProps) {
  const navigate = useNavigate();
  const { addTrip, updateTrip, deleteTrip } = useRecord();
  const [selected, setSelected] = useState<string[]>(() => {
    if (editing) return editing.peaks.map((peak) => peak.slug);
    return initialPeak && listPeaks.some((peak) => peak.slug === initialPeak)
      ? [initialPeak]
      : [];
  });
  const [selectedObjectives, setSelectedObjectives] = useState<string[]>(() => {
    if (editing) return (editing.objectives ?? []).map((objective) => objective.slug);
    return initialObjective &&
      listObjectives.some((objective) => objective.slug === initialObjective)
      ? [initialObjective]
      : [];
  });
  const [customClimbs, setCustomClimbs] = useState<DraftCustomClimb[]>(
    () =>
      editing?.customClimbs?.map((climb) => ({
        name: climb.name,
        area: climb.area ?? "",
      })) ?? [],
  );
  const [customName, setCustomName] = useState("");
  const [customArea, setCustomArea] = useState("");
  const [style, setStyle] = useState<ClimbStyle>(
    editing ? tripStyle(editing) : routeList ? "sport" : DEFAULT_CLIMB_STYLE,
  );
  const [picker, setPicker] = useState("");
  const [objectivePicker, setObjectivePicker] = useState("");
  const [precision, setPrecision] = useState<DatePrecision>(editing?.precision ?? "day");
  const [date, setDate] = useState(editing?.date ?? today());
  const [outcome, setOutcome] = useState<PeakOutcome>(
    editing?.peaks[0]?.outcome ?? editing?.customClimbs?.[0]?.outcome ?? "summit",
  );
  const [routeOutcome, setRouteOutcome] = useState<RouteOutcome>(
    editing?.objectives?.[0]?.outcome ?? "sent",
  );
  const [title, setTitle] = useState(editing?.title ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [detailsOpen, setDetailsOpen] = useState(Boolean(editing?.title || editing?.notes));
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const source: TripSource = editing?.source ?? mode;
  const selectedCount =
    selected.length + selectedObjectives.length + customClimbs.length;
  const outcomeOptions: { value: PeakOutcome; label: string }[] = [
    { value: "summit", label: climbSuccessLabel(style) },
    { value: "attempt", label: "Attempt" },
    { value: "traverse", label: "Traverse" },
  ];
  const routeOutcomeOptions: { value: RouteOutcome; label: string }[] = [
    { value: "sent", label: "Sent" },
    { value: "attempt", label: "Attempt" },
    { value: "repeat", label: "Repeat" },
  ];

  function addPeak(slug: string) {
    if (!slug || selected.includes(slug)) return;
    setSelected((current) => [...current, slug]);
    setPicker("");
    setError("");
  }

  function removePeak(slug: string) {
    setSelected((current) => current.filter((item) => item !== slug));
  }

  function addObjective(slug: string) {
    if (!slug || selectedObjectives.includes(slug)) return;
    setSelectedObjectives((current) => [...current, slug]);
    setObjectivePicker("");
    setError("");
    const objective = listObjectives.find((item) => item.slug === slug);
    const discipline = objective?.disciplines[0];
    if (discipline && isClimbStyle(discipline)) setStyle(discipline);
  }

  function removeObjective(slug: string) {
    setSelectedObjectives((current) => current.filter((item) => item !== slug));
  }

  function addCustomClimb() {
    const name = customName.trim();
    const area = customArea.trim();
    if (!name) {
      setError("Give the climb a name.");
      return;
    }
    const duplicate = customClimbs.some(
      (climb) =>
        climb.name.toLowerCase() === name.toLowerCase() &&
        climb.area.toLowerCase() === area.toLowerCase(),
    );
    if (duplicate) {
      setError("That climb is already on this trip.");
      return;
    }
    setCustomClimbs((current) => [...current, { name, area }]);
    setCustomName("");
    setCustomArea("");
    setError("");
  }

  function removeCustomClimb(index: number) {
    setCustomClimbs((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function buildInput() {
    return {
      title,
      date: dateForPrecision(date, precision),
      precision,
      source,
      notes,
      peakSlugs: selected,
      outcome,
      objectives: selectedObjectives.map((slug) => ({
        slug,
        outcome: routeOutcome,
      })),
      style,
      customClimbs: customClimbs.map((climb) => ({
        name: climb.name,
        area: climb.area || undefined,
        outcome,
      })),
    };
  }

  function validate(): boolean {
    if (!selectedCount) {
      setError("Add at least one climb.");
      return false;
    }
    if (!/^\d{4}/.test(date)) {
      setError("Add a valid date.");
      return false;
    }
    return true;
  }

  function save() {
    if (!validate()) return;
    if (editing) {
      updateTrip(editing.id, buildInput());
    } else {
      addTrip(buildInput());
    }
    navigate(returnTo, { replace: true });
  }

  function remove() {
    if (!editing) return;
    deleteTrip(editing.id);
    navigate(returnTo, { replace: true });
  }

  const available = listPeaks.filter((peak) => !selected.includes(peak.slug));
  const availableObjectives = listObjectives.filter(
    (objective) => !selectedObjectives.includes(objective.slug),
  );

  return (
    <div className="log-page">
      <form
        className="log-form"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <section className="form-section">
          <div className="form-section__head">
            <h2>Climb</h2>
            <span className="form-hint">{selectedCount} selected</span>
          </div>
          {selected.length || selectedObjectives.length || customClimbs.length ? (
            <div className="selected-peaks">
              {selected.map((slug) => {
                const peak = listPeaks.find((item) => item.slug === slug);
                return (
                  <span className="selected-peak" key={slug}>
                    {peak?.name ?? slug}
                    <button
                      type="button"
                      onClick={() => removePeak(slug)}
                      aria-label={`Remove ${peak?.name ?? slug}`}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {selectedObjectives.map((slug) => {
                const objective = listObjectives.find((item) => item.slug === slug);
                return (
                  <span className="selected-peak" key={slug}>
                    {objective?.name ?? slug}
                    <button
                      type="button"
                      onClick={() => removeObjective(slug)}
                      aria-label={`Remove ${objective?.name ?? slug}`}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {customClimbs.map((climb, index) => (
                <span className="selected-peak" key={`${climb.name}-${index}`}>
                  {climb.name}
                  {climb.area ? ` · ${climb.area}` : ""}
                  <button
                    type="button"
                    onClick={() => removeCustomClimb(index)}
                    aria-label={`Remove ${climb.name}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          {routeList ? (
            <label className="form-field">
              <span>Add a route</span>
              <select
                value={objectivePicker}
                onChange={(event) => addObjective(event.target.value)}
                aria-label="Add a route"
              >
                <option value="">Choose a route</option>
                {availableObjectives.map((objective) => (
                  <option value={objective.slug} key={objective.slug}>
                    {objective.name}
                    {objective.grade ? ` · ${objective.grade}` : ""}
                    {objective.facts?.wall ? ` · ${objective.facts.wall}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="form-field">
              <span>Add a summit</span>
              <select
                value={picker}
                onChange={(event) => addPeak(event.target.value)}
                aria-label="Add a summit"
              >
                <option value="">Choose a peak</option>
                {available.map((peak) => (
                  <option value={peak.slug} key={peak.slug}>
                    {peak.name} · {peak.range}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="form-field">
            <span>Style</span>
            <select
              value={style}
              onChange={(event) => setStyle(event.target.value as ClimbStyle)}
            >
              {CLIMB_STYLE_FAMILIES.map((family) => {
                const options = CLIMB_STYLES.filter(
                  (option) =>
                    option.family === family.id &&
                    (!option.legacy || option.id === style),
                );
                if (!options.length) return null;
                return (
                  <optgroup label={family.label} key={family.id}>
                    {options.map((option) => (
                      <option value={option.id} key={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </label>
          <p className="form-hint form-hint--start">{climbStyleSummary(style)}</p>

          <div className="form-custom">
            <div className="form-section__head">
              <h3>Another climb</h3>
              <span className="form-hint">Not in the catalogue</span>
            </div>
            <div className="form-grid">
              <label className="form-field">
                <span>Climb name</span>
                <input
                  value={customName}
                  onChange={(event) => {
                    setCustomName(event.target.value);
                    setError("");
                  }}
                  placeholder="A boulder problem or route"
                />
              </label>
              <label className="form-field">
                <span>
                  Area <em>optional</em>
                </span>
                <input
                  value={customArea}
                  onChange={(event) => setCustomArea(event.target.value)}
                  placeholder="Crag, boulder field or cave"
                />
              </label>
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="button button--small"
                onClick={addCustomClimb}
                disabled={!customName.trim()}
              >
                <Icon name="plus" size={14} /> Add another climb
              </button>
            </div>
          </div>
        </section>

        <section className="form-section">
          <div className="form-section__head">
            <h2>When</h2>
          </div>
          <div className="form-grid">
            <label className="form-field">
              <span>Date precision</span>
              <select
                value={precision}
                onChange={(event) => setPrecision(event.target.value as DatePrecision)}
              >
                <option value="day">Exact day</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>
            </label>
            <label className="form-field">
              <span>Date</span>
              {precision === "day" ? (
                <input
                  type="date"
                  value={dateInputForPrecision(date, precision)}
                  onChange={(event) => setDate(dateForPrecision(event.target.value, "day"))}
                  required
                />
              ) : precision === "month" ? (
                <input
                  type="month"
                  value={dateInputForPrecision(date, precision)}
                  onChange={(event) => setDate(dateForPrecision(`${event.target.value}-01`, "month"))}
                  required
                />
              ) : (
                <input
                  type="number"
                  min="1900"
                  max={new Date().getFullYear()}
                  value={dateInputForPrecision(date, precision)}
                  onChange={(event) => setDate(dateForPrecision(`${event.target.value}-01-01`, "year"))}
                  required
                />
              )}
            </label>
          </div>

          <div className="outcome-field">
            <span>Outcome</span>
            {routeList ? (
              <div className="segmented" role="group" aria-label="Route outcome">
                {routeOutcomeOptions.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={routeOutcome === item.value ? "is-active" : ""}
                    aria-pressed={routeOutcome === item.value}
                    onClick={() => setRouteOutcome(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="segmented" role="group" aria-label="Outcome">
                {outcomeOptions.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={outcome === item.value ? "is-active" : ""}
                    aria-pressed={outcome === item.value}
                    onClick={() => setOutcome(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <details
          className="form-extra"
          open={detailsOpen}
          onToggle={(event) => setDetailsOpen(event.currentTarget.open)}
        >
          <summary>
            <span>Add a title or notes</span>
            <small>Optional</small>
          </summary>
          <label className="form-field">
            <span>Trip title</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                selected.length > 1 || selectedObjectives.length > 1
                  ? "A climbing day"
                  : selected.length === 1
                    ? `Climbing ${listPeaks.find((peak) => peak.slug === selected[0])?.name ?? "a summit"}`
                    : selectedObjectives.length === 1
                      ? `Climbing ${
                          listObjectives.find(
                            (objective) => objective.slug === selectedObjectives[0],
                          )?.name ?? "a route"
                        }`
                      : "Climbing day"
              }
            />
          </label>
          <label className="form-field">
            <span>Notes</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
              placeholder="Conditions, companions, the thing you want to remember."
            />
          </label>
        </details>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-actions form-actions--log">
          <button type="submit" className="button button--bright">
            <Icon name="check" size={16} /> {editing ? "Save changes" : "Save climb"}
          </button>
          <Link to={returnTo} className="button button--quiet">
            Cancel
          </Link>
          {editing ? (
            confirmingDelete ? (
              <span className="delete-confirm" role="group" aria-label="Confirm deletion">
                <span>Remove this trip?</span>
                <button type="button" className="text-button text-button--danger" onClick={remove}>
                  Delete
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setConfirmingDelete(false)}
                >
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="text-button text-button--danger"
                onClick={() => setConfirmingDelete(true)}
              >
                Delete trip
              </button>
            )
          ) : null}
        </div>
      </form>
    </div>
  );
}

export default function LogPage() {
  const { profile, trips, hydrated } = useRecord();
  const location = useLocation();
  const [params] = useSearchParams();
  const tripId = params.get("trip");
  const editing = tripId ? trips.find((trip) => trip.id === tripId) : undefined;
  const mode: TripSource = params.get("mode") === "backfill" ? "backfill" : "manual";
  const listId = params.get("list") ?? undefined;
  const list = listId ? getList(listId) : undefined;
  const listPeaks = list?.peaks ?? PEAKS;
  const routeList =
    list?.subject === "route" || Boolean(editing?.objectives?.length);
  const listObjectives = list?.subject === "route"
    ? list.objectives
    : (editing?.objectives ?? []).flatMap((objective) => {
        const found = getObjective(objective.slug);
        return found ? [found] : [];
      });
  const initialPeak = params.get("peak") ?? undefined;
  const initialObjective = params.get("objective") ?? undefined;
  const returnTo = safeReturnTo(
    params.get("returnTo") ??
      (list ? `/lists/${list.slug}` : "/progress"),
  );
  const current = `${location.pathname}${location.search}`;

  if (!hydrated) return <div className="content-page" aria-busy="true" />;
  if (!profile) {
    return <Navigate to={`/signin?returnTo=${encodeURIComponent(current)}`} replace />;
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow={editing ? "Edit climb" : mode === "backfill" ? "Past climb" : "Quick log"}
        title={
          <>
            {editing ? (
              <>
                Edit <span className="display-italic">climb.</span>
              </>
            ) : mode === "backfill" ? (
              <>
                Add a <span className="display-italic">past climb.</span>
              </>
            ) : (
              <>
                Log a <span className="display-italic">climb.</span>
              </>
            )}
          </>
        }
        description={list?.title}
      />

      <LogForm
        key={
          editing?.id ??
          `${initialPeak ?? "new"}-${initialObjective ?? "none"}-${mode}-${listId ?? "all"}`
        }
        editing={editing}
        initialPeak={initialPeak}
        initialObjective={initialObjective}
        mode={mode}
        listPeaks={listPeaks}
        listObjectives={listObjectives}
        routeList={routeList}
        returnTo={returnTo}
      />
    </div>
  );
}
