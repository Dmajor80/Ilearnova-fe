import { useEffect, useId, useState } from "react";
import { Download, ImageOff, Save, Trash2, Upload } from "lucide-react";
import { schoolProfileApi } from "@/api/schoolProfileApi";
import { fieldErrorsOf, keepShown, saveBlob } from "@/lib/apiHelpers";
import { FormSkeleton } from "@/components/ui/Skeleton";

const MOTTO_MAX = 150;
const NOTE_MAX = 500;
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = ["image/png", "image/jpeg"];
const LOGO_EXTENSIONS = /\.(png|jpe?g)$/i;

const TEXT_FIELDS = [
  "motto",
  "description",
  "address",
  "phone_number",
  "email",
  "website",
  "next_term_begins",
  "report_card_note",
];
const SHOWN_FIELDS = [
  ...TEXT_FIELDS,
  "logo",
  "remove_logo",
  "principal_signature",
  "remove_principal_signature",
  "school_stamp",
  "remove_school_stamp",
];

const toForm = (profile) =>
  Object.fromEntries(TEXT_FIELDS.map((field) => [field, profile?.[field] ?? ""]));

/** Why a chosen file can't be uploaded as a branding image, or null when it can. */
export function imageProblem(file, label = "The logo") {
  const isImage = LOGO_TYPES.includes(file.type) || (!file.type && LOGO_EXTENSIONS.test(file.name));
  if (!isImage) return `${label} must be a PNG or JPEG image.`;
  if (file.size > LOGO_MAX_BYTES) return `${label} must be 2 MB or smaller.`;
  return null;
}

/** Backwards-compatible alias used in tests. */
export function logoProblem(file) {
  return imageProblem(file, "The logo");
}

/** An object URL for `blob`, revoked when it changes or on unmount. */
function useObjectUrl(blob) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

const inputClass = (error) =>
  `w-full rounded-lg border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 ${
    error ? "border-red-400" : "border-gray-300"
  }`;

function Field({ label, error, help, counter, children }) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help || counter ? helpId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-gray-800">
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {(help || counter) && (
        <p id={helpId} className="flex justify-between gap-2 text-xs text-gray-500">
          <span>{help}</span>
          {counter && <span>{counter}</span>}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function ImageAssetField({
  title,
  uploadLabel,
  removeLabel,
  emptyLabel,
  currentAlt,
  newAlt,
  saveHint,
  removeHint,
  previewUrl,
  showsImage,
  hasFile,
  removing,
  saving,
  message,
  onChoose,
  onClear,
}) {
  const inputId = useId();
  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium text-gray-800">{title}</span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={hasFile ? newAlt : currentAlt}
              className="h-full w-full object-contain"
            />
          ) : (
            <ImageOff className="h-8 w-8 text-gray-400" aria-label={emptyLabel} role="img" />
          )}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              className="sr-only"
              onChange={onChoose}
              disabled={saving}
              aria-describedby={`${inputId}-help`}
            />
            <label
              htmlFor={inputId}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
            >
              <Upload className="h-4 w-4" /> {uploadLabel}
            </label>
            {showsImage && (
              <button
                type="button"
                onClick={onClear}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" /> {removeLabel}
              </button>
            )}
          </div>
          <p id={`${inputId}-help`} className="text-xs text-gray-500">
            PNG or JPEG, up to 2 MB.
            {hasFile && ` ${saveHint}`}
            {removing && ` ${removeHint}`}
          </p>
          {message && (
            <p role="alert" className="text-sm text-red-700">
              {message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function useAssetState(hasSaved, fetcher, profile, label) {
  const [blob, setBlob] = useState(null);
  const [file, setFile] = useState(null);
  const [remove, setRemove] = useState(false);
  const [error, setError] = useState(null);
  const savedUrl = useObjectUrl(blob);
  const chosenUrl = useObjectUrl(file);

  useEffect(() => {
    if (!hasSaved) {
      setBlob(null);
      return undefined;
    }
    let active = true;
    fetcher()
      .then((res) => active && setBlob(res instanceof Blob ? res : null))
      .catch(() => active && setBlob(null));
    return () => {
      active = false;
    };
  }, [hasSaved, fetcher, profile]);

  const choose = (onValid) => (event) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    const problem = imageProblem(picked, label);
    setError(problem);
    if (problem) return;
    setFile(picked);
    setRemove(false);
    onValid?.();
  };

  const clear = (onClear) => () => {
    setError(null);
    if (file) setFile(null);
    else setRemove(true);
    onClear?.();
  };

  const reset = () => {
    setFile(null);
    setRemove(false);
    setError(null);
  };

  return {
    file,
    remove,
    error,
    previewUrl: chosenUrl || (remove ? null : savedUrl),
    shows: Boolean(file) || (hasSaved && !remove),
    choose,
    clear,
    reset,
  };
}

/**
 * School admins set the school's logo, principal's signature, school stamp,
 * next term resumption date and texts that report cards show.
 */
export default function OrganizationSchoolProfile() {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState(toForm(null));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);

  const logo = useAssetState(Boolean(profile?.has_logo), schoolProfileApi.logo, profile, "The logo");
  const signature = useAssetState(
    Boolean(profile?.has_principal_signature),
    schoolProfileApi.signature,
    profile,
    "The principal's signature"
  );
  const stamp = useAssetState(
    Boolean(profile?.has_school_stamp),
    schoolProfileApi.stamp,
    profile,
    "The school stamp"
  );

  const load = (data) => {
    setProfile(data);
    setForm(toForm(data));
  };

  useEffect(() => {
    let active = true;
    schoolProfileApi
      .get()
      .then((data) => active && load(data))
      .catch((err) => active && setLoadError(fieldErrorsOf(err)._general || "Could not load the school profile."));
    return () => {
      active = false;
    };
  }, []);

  if (!profile) {
    return loadError ? (
      <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">
        {loadError}
      </p>
    ) : (
      <FormSkeleton fields={8} label="Loading school profile" className="rounded-xl bg-white p-6 shadow-sm" />
    );
  }

  const changed = Object.fromEntries(
    TEXT_FIELDS.filter((field) => form[field] !== (profile[field] ?? "")).map((field) => [field, form[field]])
  );
  const dirty =
    Object.keys(changed).length > 0 ||
    Boolean(logo.file) ||
    logo.remove ||
    Boolean(signature.file) ||
    signature.remove ||
    Boolean(stamp.file) ||
    stamp.remove;

  const setField = (field) => (event) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [field]: value }));
    setMessage(null);
  };

  const save = async () => {
    const changes = { ...changed };
    if (logo.file) changes.logo = logo.file;
    else if (logo.remove) changes.remove_logo = "true";
    if (signature.file) changes.principal_signature = signature.file;
    else if (signature.remove) changes.remove_principal_signature = "true";
    if (stamp.file) changes.school_stamp = stamp.file;
    else if (stamp.remove) changes.remove_school_stamp = "true";
    setSaving(true);
    setMessage(null);
    setErrors({});
    try {
      const data = await schoolProfileApi.save(changes);
      load(data);
      logo.reset();
      signature.reset();
      stamp.reset();
      setMessage("School profile saved.");
    } catch (err) {
      const found = keepShown(fieldErrorsOf(err), SHOWN_FIELDS);
      if (err?.status === 403) found._general = "Only school admins can change the school profile.";
      setErrors(found);
    } finally {
      setSaving(false);
    }
  };

  const downloadSample = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const blob = await schoolProfileApi.sampleReportCard();
      saveBlob(blob, "sample-report-card.pdf");
    } catch (err) {
      setDownloadError(fieldErrorsOf(err)._general || "Could not download the sample report card.");
    } finally {
      setDownloading(false);
    }
  };

  const counter = (value, max) => `${max - value.length} characters left`;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-gray-900">School profile</h2>
        <p className="mt-1 text-sm text-gray-600">
          Your logo and these details appear on your students' report cards.
        </p>
      </header>

      {message && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {message}
        </p>
      )}
      {errors._general && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {errors._general}
        </p>
      )}

      <section className="space-y-6 rounded-xl bg-white p-4 shadow-sm md:p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm font-medium text-gray-500">School name</dt>
            <dd className="mt-1 font-semibold text-gray-900">{profile.name}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">School code</dt>
            <dd className="mt-1 font-mono text-gray-900">{profile.code || "—"}</dd>
          </div>
        </dl>

        <ImageAssetField
          title="Logo"
          uploadLabel="Upload logo"
          removeLabel="Remove logo"
          emptyLabel="No logo"
          currentAlt="Current school logo"
          newAlt="New logo preview"
          saveHint="Save to use this logo."
          removeHint="The logo will be removed when you save."
          previewUrl={logo.previewUrl}
          showsImage={logo.shows}
          hasFile={Boolean(logo.file)}
          removing={logo.remove}
          saving={saving}
          message={logo.error || errors.logo || errors.remove_logo}
          onChoose={logo.choose(() => {
            setMessage(null);
            setErrors((current) => ({ ...current, logo: undefined }));
          })}
          onClear={logo.clear(() => setMessage(null))}
        />

        <div className="grid gap-6 border-t pt-4 sm:grid-cols-2">
          <ImageAssetField
            title="Principal's signature (optional)"
            uploadLabel="Upload signature"
            removeLabel="Remove signature"
            emptyLabel="No signature"
            currentAlt="Current principal signature"
            newAlt="New signature preview"
            saveHint="Save to use this signature on report cards."
            removeHint="The signature will be removed when you save."
            previewUrl={signature.previewUrl}
            showsImage={signature.shows}
            hasFile={Boolean(signature.file)}
            removing={signature.remove}
            saving={saving}
            message={signature.error || errors.principal_signature || errors.remove_principal_signature}
            onChoose={signature.choose(() => {
              setMessage(null);
              setErrors((current) => ({ ...current, principal_signature: undefined }));
            })}
            onClear={signature.clear(() => setMessage(null))}
          />
          <ImageAssetField
            title="School stamp (optional)"
            uploadLabel="Upload stamp"
            removeLabel="Remove stamp"
            emptyLabel="No stamp"
            currentAlt="Current school stamp"
            newAlt="New stamp preview"
            saveHint="Save to use this stamp on report cards."
            removeHint="The stamp will be removed when you save."
            previewUrl={stamp.previewUrl}
            showsImage={stamp.shows}
            hasFile={Boolean(stamp.file)}
            removing={stamp.remove}
            saving={saving}
            message={stamp.error || errors.school_stamp || errors.remove_school_stamp}
            onChoose={stamp.choose(() => {
              setMessage(null);
              setErrors((current) => ({ ...current, school_stamp: undefined }));
            })}
            onClear={stamp.clear(() => setMessage(null))}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Motto" error={errors.motto} counter={counter(form.motto, MOTTO_MAX)}>
              {(props) => (
                <input {...props} value={form.motto} maxLength={MOTTO_MAX} disabled={saving} onChange={setField("motto")} className={inputClass(errors.motto)} />
              )}
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="About the school" error={errors.description}>
              {(props) => (
                <textarea {...props} rows={3} value={form.description} disabled={saving} onChange={setField("description")} className={inputClass(errors.description)} />
              )}
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Address" error={errors.address}>
              {(props) => (
                <textarea {...props} rows={2} value={form.address} disabled={saving} onChange={setField("address")} className={inputClass(errors.address)} />
              )}
            </Field>
          </div>
          <Field label="Phone" error={errors.phone_number}>
            {(props) => (
              <input {...props} type="tel" value={form.phone_number} disabled={saving} onChange={setField("phone_number")} className={inputClass(errors.phone_number)} />
            )}
          </Field>
          <Field label="Email" error={errors.email}>
            {(props) => (
              <input {...props} type="email" value={form.email} disabled={saving} onChange={setField("email")} className={inputClass(errors.email)} />
            )}
          </Field>
          <div className="sm:col-span-2">
            <Field label="Website" error={errors.website} help="e.g. https://www.yourschool.edu.ng">
              {(props) => (
                <input {...props} type="url" value={form.website} disabled={saving} onChange={setField("website")} className={inputClass(errors.website)} />
              )}
            </Field>
          </div>
          <Field
            label="Next term begins"
            error={errors.next_term_begins}
            help="Shown on every student's report card and PDF (leave blank for a printable line)."
          >
            {(props) => (
              <input
                {...props}
                type="date"
                value={form.next_term_begins}
                disabled={saving}
                onChange={setField("next_term_begins")}
                className={inputClass(errors.next_term_begins)}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Note on report cards"
              error={errors.report_card_note}
              help="Printed on every report card, e.g. Next term begins 12 January 2027."
              counter={counter(form.report_card_note, NOTE_MAX)}
            >
              {(props) => (
                <textarea {...props} rows={3} value={form.report_card_note} maxLength={NOTE_MAX} disabled={saving} onChange={setField("report_card_note")} className={inputClass(errors.report_card_note)} />
              )}
            </Field>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-4 shadow-sm md:p-6">
        <div>
          <h3 className="font-semibold text-gray-900">Preview on a report card</h3>
          <p className="mt-1 text-sm text-gray-600">
            A report card with sample results that shows how your saved logo and texts look.
          </p>
          {downloadError && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {downloadError}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={downloadSample}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> {downloading ? "Preparing…" : "Download sample report card"}
        </button>
      </section>
    </div>
  );
}
