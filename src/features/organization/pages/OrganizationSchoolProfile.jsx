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

const TEXT_FIELDS = ["motto", "description", "address", "phone_number", "email", "website", "report_card_note"];
const SHOWN_FIELDS = [...TEXT_FIELDS, "logo", "remove_logo"];

const toForm = (profile) =>
  Object.fromEntries(TEXT_FIELDS.map((field) => [field, profile?.[field] ?? ""]));

/** Why a chosen file can't be the logo, or null when it can. */
export function logoProblem(file) {
  const isImage = LOGO_TYPES.includes(file.type) || (!file.type && LOGO_EXTENSIONS.test(file.name));
  if (!isImage) return "The logo must be a PNG or JPEG image.";
  if (file.size > LOGO_MAX_BYTES) return "The logo must be 2 MB or smaller.";
  return null;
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

/**
 * School admins set the school's logo and the texts (motto, contact details,
 * a note) that report card PDFs show.
 */
export default function OrganizationSchoolProfile() {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState(toForm(null));
  const [logoBlob, setLogoBlob] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [logoError, setLogoError] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const logoInputId = useId();

  const savedLogoUrl = useObjectUrl(logoBlob);
  const chosenLogoUrl = useObjectUrl(logoFile);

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

  // The saved logo is behind auth, so fetch it as a blob; again after each
  // save (a new `profile`), as the logo may have changed.
  const hasLogo = Boolean(profile?.has_logo);
  useEffect(() => {
    if (!hasLogo) {
      setLogoBlob(null);
      return undefined;
    }
    let active = true;
    schoolProfileApi
      .logo()
      .then((blob) => active && setLogoBlob(blob instanceof Blob ? blob : null))
      .catch(() => active && setLogoBlob(null));
    return () => {
      active = false;
    };
  }, [hasLogo, profile]);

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
  const dirty = Object.keys(changed).length > 0 || Boolean(logoFile) || removeLogo;

  const setField = (field) => (event) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [field]: value }));
    setMessage(null);
  };

  const chooseLogo = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage(null);
    const problem = logoProblem(file);
    setLogoError(problem);
    if (problem) return;
    setLogoFile(file);
    setRemoveLogo(false);
    setErrors((current) => ({ ...current, logo: undefined }));
  };

  const clearLogo = () => {
    setMessage(null);
    setLogoError(null);
    if (logoFile) setLogoFile(null);
    else setRemoveLogo(true);
  };

  const save = async () => {
    const changes = { ...changed };
    if (logoFile) changes.logo = logoFile;
    else if (removeLogo) changes.remove_logo = "true";
    setSaving(true);
    setMessage(null);
    setErrors({});
    try {
      const data = await schoolProfileApi.save(changes);
      load(data);
      setLogoFile(null);
      setRemoveLogo(false);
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

  const previewUrl = chosenLogoUrl || (removeLogo ? null : savedLogoUrl);
  const showsLogo = Boolean(logoFile) || (hasLogo && !removeLogo);
  const logoMessage = logoError || errors.logo || errors.remove_logo;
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

        <div className="space-y-2">
          <span className="block text-sm font-medium text-gray-800">Logo</span>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={logoFile ? "New logo preview" : "Current school logo"}
                  className="h-full w-full object-contain"
                />
              ) : (
                <ImageOff className="h-8 w-8 text-gray-400" aria-label="No logo" role="img" />
              )}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  id={logoInputId}
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  className="sr-only"
                  onChange={chooseLogo}
                  disabled={saving}
                  aria-describedby={`${logoInputId}-help`}
                />
                <label
                  htmlFor={logoInputId}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
                >
                  <Upload className="h-4 w-4" /> Upload logo
                </label>
                {showsLogo && (
                  <button
                    type="button"
                    onClick={clearLogo}
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" /> Remove logo
                  </button>
                )}
              </div>
              <p id={`${logoInputId}-help`} className="text-xs text-gray-500">
                PNG or JPEG, up to 2 MB.
                {logoFile && " Save to use this logo."}
                {removeLogo && " The logo will be removed when you save."}
              </p>
              {logoMessage && (
                <p role="alert" className="text-sm text-red-700">
                  {logoMessage}
                </p>
              )}
            </div>
          </div>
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
