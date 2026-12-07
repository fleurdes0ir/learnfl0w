"use client";

import { useState, type FormEvent } from "react";
import { AsyncState } from "@/components/AsyncState";
import { apiClient } from "@/lib/api/client";
import type {
  Course,
  Grade,
  TranscriptEntry,
  TranscriptEntryInput,
  TranscriptImportResult,
} from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { id } from "@/lib/i18n/id";

const copy = id.profile;
const grades: Grade[] = ["A", "AB", "B", "BC", "C", "D", "E"];

async function loadTranscript() {
  const [courses, entries] = await Promise.all([
    apiClient.listCourses(),
    apiClient.getTranscript(),
  ]);
  return { courses, entries };
}

function TranscriptEditor({ courses, entries }: { courses: Course[]; entries: TranscriptEntry[] }) {
  const [draft, setDraft] = useState<TranscriptEntryInput[]>(
    entries.map(({ course_id, grade_letter, semester_taken }) => ({
      course_id,
      grade_letter,
      semester_taken: semester_taken ?? undefined,
    })),
  );
  const [dirty, setDirty] = useState(false);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<TranscriptImportResult>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [reloadNeeded, setReloadNeeded] = useState(false);
  const names = new Map(courses.map((course) => [course.id, course.name]));
  const available = courses.filter(
    (course) => !draft.some((entry) => entry.course_id === course.id),
  );

  function update(next: TranscriptEntryInput[]) {
    setDirty(true);
    setNotice("");
    setDraft(next);
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const course = available.find(({ id }) => id === form.get("course"));
    const grade = grades.find((value) => value === form.get("grade"));
    if (!course || !grade) return;
    const semester = form.get("semester");
    update([
      ...draft,
      {
        course_id: course.id,
        grade_letter: grade,
        semester_taken: semester ? Number(semester) : undefined,
      },
    ]);
    event.currentTarget.reset();
  }

  async function perform(action: () => Promise<void>) {
    setPending(true);
    setError(undefined);
    setNotice("");
    try {
      await action();
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }

  function accept(entries: TranscriptEntry[]) {
    setDraft(entries);
    setDirty(false);
    setReloadNeeded(false);
  }

  function runImport(dryRun: boolean) {
    if (!file || dirty) return;
    const maxBytes = file.name.toLowerCase().endsWith(".pdf") ? 5 * 1024 * 1024 : 1024 * 1024;
    if (file.size > maxBytes) {
      setError(copy.csvSize);
      return;
    }
    void perform(async () => {
      if (dryRun) setPreview(undefined);
      const result = await apiClient.importTranscriptCsv(file, dryRun);
      setPreview(result);
      if (!dryRun) {
        setReloadNeeded(true);
        accept(await apiClient.getTranscript());
        setNotice(copy.imported(result.saved_count ?? 0));
      }
    });
  }

  return (
    <section className="page-stack" aria-label={copy.transcript}>
      <h2>{copy.transcript}</h2>
      <div className="panel">
        <h3>{copy.manual}</h3>
        {draft.length === 0 && <p>{copy.noEntries}</p>}
        <fieldset className="transcript-list" disabled={pending || reloadNeeded}>
          {draft.map((entry) => {
            const name =
              names.get(entry.course_id) ??
              entries.find((item) => item.course_id === entry.course_id)?.course_name ??
              entry.course_id;
            return (
              <div key={entry.course_id} className="transcript-row">
                <strong>{name}</strong>
                <label>
                  {copy.grade}
                  <select
                    value={entry.grade_letter}
                    onChange={(event) => {
                      const grade = grades.find((value) => value === event.target.value);
                      if (grade)
                        update(
                          draft.map((item) =>
                            item === entry ? { ...entry, grade_letter: grade } : item,
                          ),
                        );
                    }}
                  >
                    {grades.map((grade) => (
                      <option key={grade}>{grade}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {copy.taken}
                  <select
                    value={entry.semester_taken ?? ""}
                    onChange={(event) => {
                      const semester = event.target.value;
                      update(
                        draft.map((item) =>
                          item === entry
                            ? { ...entry, semester_taken: semester ? Number(semester) : undefined }
                            : item,
                        ),
                      );
                    }}
                  >
                    <option value="">—</option>
                    {Array.from({ length: 8 }, (_, i) => (
                      <option key={i + 1}>{i + 1}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="btn"
                  aria-label={`${id.common.delete} ${name}`}
                  onClick={() => update(draft.filter((item) => item !== entry))}
                >
                  {id.common.delete}
                </button>
              </div>
            );
          })}
        </fieldset>
        {courses.length === 0 && <p>{copy.noCourses}</p>}
        {available.length > 0 && (
          <form onSubmit={add}>
            <fieldset className="form-grid" disabled={pending || reloadNeeded}>
              <label>
                {copy.course}
                <select name="course" defaultValue="" required>
                  <option value="">{copy.chooseCourse}</option>
                  {available.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.code} · {course.name}
                      {course.is_mappable ? "" : ` (${copy.unmapped})`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {copy.grade}
                <select name="grade">
                  {grades.map((grade) => (
                    <option key={grade}>{grade}</option>
                  ))}
                </select>
              </label>
              <label>
                {copy.taken}
                <input name="semester" type="number" min={1} max={8} />
              </label>
              <button className="btn">{copy.add}</button>
            </fieldset>
          </form>
        )}
        <button
          className="btn btn--primary"
          disabled={!dirty || pending || reloadNeeded}
          onClick={() =>
            void perform(async () => {
              accept(
                await apiClient.putTranscript(
                  draft.map(({ course_id, grade_letter, semester_taken }) => ({
                    course_id,
                    grade_letter,
                    semester_taken: semester_taken ?? undefined,
                  })),
                ),
              );
              setNotice(copy.savedTranscript);
            })
          }
        >
          {copy.saveTranscript}
        </button>
        {dirty && (
          <button
            className="btn"
            disabled={pending}
            onClick={() => void perform(async () => accept(await apiClient.getTranscript()))}
          >
            {id.common.cancel}
          </button>
        )}
      </div>
      <div className="panel">
        <h3>{copy.csv}</h3>
        <p>{copy.csvHelp}</p>
        {dirty && <p>{copy.saveOrCancel}</p>}
        <label>
          {copy.csvFile}
          <input
            type="file"
            accept=".csv,text/csv,.pdf,application/pdf"
            disabled={pending}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
              setPreview(undefined);
              setError(undefined);
              setNotice("");
            }}
          />
        </label>
        <button
          className="btn"
          disabled={!file || pending || dirty || reloadNeeded}
          onClick={() => runImport(true)}
        >
          {copy.preview}
        </button>
        {preview && (
          <div className="csv-preview" aria-live="polite">
            <h4>{copy.valid}</h4>
            {preview.valid?.length ? (
              <ul>
                {preview.valid.map((entry) => (
                  <li key={entry.course_id}>
                    {names.get(entry.course_id) ?? entry.course_id} · {entry.grade_letter} ·{" "}
                    {entry.semester_taken ?? "—"}
                  </li>
                ))}
              </ul>
            ) : (
              <p>{copy.noValid}</p>
            )}
            <h4>{copy.invalid}</h4>
            {preview.invalid?.length ? (
              <ul>
                {preview.invalid.map((row, index) => (
                  <li key={index}>
                    {row.line} · {row.raw} · {row.reason}
                    {!!row.suggestions?.length && (
                      <small>
                        {copy.suggestions} · {row.suggestions.join(", ")}
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>{copy.noInvalid}</p>
            )}
            {preview.dry_run && (
              <button
                className="btn btn--primary"
                disabled={!preview.valid?.length || dirty || pending || reloadNeeded}
                onClick={() => runImport(false)}
              >
                {copy.import}
              </button>
            )}
          </div>
        )}
      </div>
      <AsyncState
        loading={pending}
        error={error}
        onRetry={
          reloadNeeded
            ? () => void perform(async () => accept(await apiClient.getTranscript()))
            : undefined
        }
      >
        {null}
      </AsyncState>
      {notice && (
        <p role="status" className="success-note">
          {notice} {copy.regenerate}
        </p>
      )}
    </section>
  );
}

export function Transcript() {
  const resource = useResource(loadTranscript);
  return (
    <AsyncState loading={resource.loading} error={resource.error} onRetry={resource.retry}>
      {resource.data && <TranscriptEditor {...resource.data} />}
    </AsyncState>
  );
}
