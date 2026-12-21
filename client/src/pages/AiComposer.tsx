import { useEffect, useState } from "react";
import { PLATFORMS } from "../assets/assets";
import {
  ArrowRightIcon,
  CalendarIcon,
  ClockIcon,
  HistoryIcon,
  Loader2Icon,
  PencilIcon,
  TimerIcon,
  UploadIcon,
  Wand2Icon,
  XIcon,
} from "lucide-react";
import api from "../api/axios";
import toast from "react-hot-toast";

const AiComposer = () => {
  const [prompt, setPrompt] = useState<string>("");
  const [tone, setTone] = useState<string>("Professional");
  const [generateImage, setGenerateImage] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [generations, setGenerations] = useState<any[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [imageDraft, setImageDraft] = useState<{
    id: string;
    file: File;
    url: string;
  } | null>(null);

  useEffect(() => {
    if (imageDraft) return () => URL.revokeObjectURL(imageDraft.url);
  }, [imageDraft]);

  const saveGeneration = async () => {
    const id = imageDraft?.id ?? editingId;
    if (!id || saving || (!imageDraft && !draft.trim())) return;
    setSaving(true);
    try {
      const form = new FormData();
      if (imageDraft) form.append("media", imageDraft.file);
      const { data } = await api.patch(
        `/api/posts/generations/${id}`,
        imageDraft ? form : { content: draft },
      );
      setGenerations((items) =>
        items.map((item) => (item._id === id ? data : item)),
      );
      setEditingId(null);
      setImageDraft(null);
      toast.success(imageDraft ? "Image saved" : "Content saved");
    } catch {
      toast.error(imageDraft ? "Could not upload image. Please try again." : "Could not save content. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  //Scheduling state
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [schedulerId, setSchedulerId] = useState<string | null>(null);
  const activeScheduler = generations.find((gen) => gen._id === schedulerId);
  const editingPreview = schedulerId !== null && editingId === schedulerId;
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const hasDraft = editingId !== null || imageDraft !== null;

  const renderImage = (gen: { _id: string; mediaUrl?: string }, overlay = false) => {
    const preview = imageDraft?.id === gen._id && overlay === !!activeScheduler
      ? imageDraft.url : null;
    const src = preview || gen.mediaUrl;
    return (
      <div className="space-y-2">
        {src && (
          <img
            src={src}
            alt={preview ? "New image preview" : "Post image"}
            className={`w-full aspect-video rounded-xl bg-slate-50 ${overlay || preview ? "object-contain" : "object-cover"}`}
          />
        )}
        <div className="flex items-center justify-end gap-3 text-xs">
          {preview ? (
            <>
              <button disabled={saving} onClick={() => setImageDraft(null)}
                className="text-slate-600 hover:text-slate-900">Cancel</button>
              <button disabled={saving} onClick={saveGeneration}
                className="rounded-lg bg-red-500 px-3 py-2 text-white hover:bg-red-600 disabled:opacity-50">
                {saving ? "Uploading…" : "Save"}
              </button>
            </>
          ) : (
            <label className="relative flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-red-600 hover:bg-red-100 focus-within:ring-2 has-disabled:opacity-40">
              <UploadIcon className="size-4" /> Upload new
              <input
                type="file"
                aria-label="Upload new image"
                className="absolute inset-0 w-full cursor-pointer opacity-0"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={hasDraft || loading || scheduling}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
                    || file.size > 50 * 1024 * 1024) {
                    toast.error("Choose a JPG, PNG, WebP or GIF up to 50 MB.");
                    return;
                  }
                  setImageDraft({ id: gen._id, file, url: URL.createObjectURL(file) });
                }}
              />
            </label>
          )}
        </div>
      </div>
    );
  };
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const fetchGeneration = async () => {
    try {
      const { data } = await api.get("/api/posts/generations");
      setGenerations(data);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Error fetching generations",
      );
    }
  };
  const fetchConnectedAccounts = async () => {
    try {
      const { data } = await api.get("/api/accounts");

      const connected = data
        .filter((account: any) => account.status === "connected")
        .map((account: any) => account.platform);

      setConnectedPlatforms(connected);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "Failed to load connected accounts",
      );
    }
  };
  useEffect(() => {
    fetchGeneration();
    fetchConnectedAccounts();

    const interval = setInterval(() => {
      fetchConnectedAccounts();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const handleGenerate = async () => {
    throw new Error(
      toast.error(
        "AI generation is temporarily unavailable due to limited tokens.",
      ),
    );
    if (!prompt) {
      toast.error("Please enter a prompt to generate content.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/api/posts/generations", {
        prompt,
        tone,
        generateImage,
      });
      setGenerations((prev) => [data, ...prev]);
      setSchedulerId(data._id);
      setPrompt("");
      toast.success("Content generated successfully!");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          error?.message ||
          "Error generating content",
      );
    } finally {
      setLoading(false);
    }
  };
  const handleSchedule = async () => {
    if (!activeScheduler || hasDraft || scheduling) return;
    if (selectedPlatforms.length === 0) {
      toast.error("Please select at least one platform to schedule the post.");
      return;
    }
    if (!scheduledDate || !scheduledTime) {
      toast.error("Please select a valid date and time for scheduling.");
      return;
    }
    const scheduledFor = new Date(
      `${scheduledDate}T${scheduledTime}`,
    ).toISOString();
    setScheduling(true);
    try {
      await api.post("/api/posts", {
        content: activeScheduler.content,
        scheduledFor,
        platforms: selectedPlatforms,
        mediaUrl: activeScheduler.mediaUrl,
        mediaType: activeScheduler.mediaType,
        requestId,
      });
      toast.success("AI Post Scheduled");
      setRequestId(crypto.randomUUID());
      setSchedulerId(null);
      setScheduledDate("");
      setScheduledTime("");
      setSelectedPlatforms([]);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to schedule post");
    } finally {
      setScheduling(false);
    }
  };

  const tones = ["Professional", "Creative", "Funny", "Minimalist", "Excited"];

  return (
    <div className="max-w-4xl mx-auto space-y-12 pb-20 animate-in fade-in duration-700 ">
      {/* input section*/}
      <div className="space-y-6 text-center mt-6 sm:mt-16">
        <h1 className="text-3xl text-slate-700 tracking-tight">
          What Should We Create Today?
        </h1>
        <div className="mt-6 sm:mt-10 bg-white border border-slate-300 rounded-xl focus-within:border-slate-500">
          <textarea
            className="block w-full p-4 sm:p-6 rounded-xl text-slate-900 placeholder-slate-400 outline-none focus:border-slate-400 transition resize-y min-h-28"
            placeholder="Share your idea...(e.g. A post about the launch of our new eco-friendly coffe beans)"
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
            }}
          />
          <div className="flex flex-wrap justify-end items-center gap-2 p-2 sm:p-3 text-sm">
            <button
              onClick={() => setGenerateImage(!generateImage)}
              className="flex items-center gap-2 bg-red-50 py-2.5 px-2 sm:px-3 rounded-lg"
            >
              <span>Ai Image</span>
              <div
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none ${generateImage ? "bg-red-500" : "bg-slate-200"}`}
              >
                <span
                  className={`pointer-events-none size-4 transform translate-y-0.5 rounded-full bg-white transition ${generateImage ? "translate-x-4.5" : "translate-x-0.5"}`}
                />
              </div>
            </button>
            <button
              onClick={handleGenerate}
              disabled={loading || hasDraft}
              className="bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-lg"
            >
              {loading ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  Generate
                  <ArrowRightIcon className="size-4" />
                </>
              )}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {tones.map((items) => (
            <button
              key={items}
              onClick={() => setTone(items)}
              className={`px-4 py-1.5 rounded-full text-sm transition-all border ${tone === items ? "bg-red-500 text-white border-red-500" : "bg-white border-slate-500 hover:border-slate-300"}`}
            >
              {items}
            </button>
          ))}
        </div>
      </div>

      {/* Ai Generated Posts*/}
      <div className="space-y-6 pt-12 border-t border-slate-300">
        <div className="flex flex-wrap gap-2 items-center justify-between text-slate-600">
          <div className="flex items-center gap-2">
            <HistoryIcon className="size-5" />
            <h2 className="text-xl">Recent Generations</h2>
          </div>
          <span className="text-sm text-slate-500 bg-slate-50 px-2">
            {generations.length} total
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
          {generations.map((gen) => (
            <div
              key={gen._id}
              className="group bg-white rounded-2xl border border-slate-100 p-5 hover:border-red-200 transition-all relative overflow-hidden"
            >
              <div className="flex flex-col h-full space-y-4">
                <div className="flex flex-wrap gap-2 items-center justify-between">
                  <span className="text-xs text-slate-400 uppercase tracking-widest">
                    {new Date(gen.createdAt).toLocaleString()}
                  </span>
                  <span className="text-xs text-red-500 bg-red-50 px-2 py-0.5 rounded-md">
                    {gen.tone}
                  </span>
                </div>
                {!activeScheduler && editingId === gen._id ? (
                  <textarea
                    autoFocus
                    aria-label="Generated content"
                    rows={6}
                    disabled={saving}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-700 focus:outline-red-400"
                  />
                ) : (
                  <p className="text-sm text-slate-600 wrap-anywhere whitespace-pre-wrap line-clamp-3 leading-relaxed flex-1">
                    {gen.content}
                  </p>
                )}
                {renderImage(gen)}
                <div className="flex items-center gap-2 pt-2">
                  {!activeScheduler && editingId === gen._id ? (
                    <>
                      <button
                        disabled={saving || !draft.trim()}
                        onClick={saveGeneration}
                        className="flex-1 bg-red-500 hover:bg-red-600 text-white text-xs py-2.5 rounded-lg disabled:opacity-50"
                      >
                        {saving ? "Saving…" : "Save"}
                      </button>
                      <button
                        disabled={saving}
                        onClick={() => setEditingId(null)}
                        className="text-xs text-slate-600 px-3 py-2.5 rounded-lg hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        disabled={hasDraft || loading}
                        onClick={() => {
                          setDraft(gen.content);
                          setEditingId(gen._id);
                        }}
                        className="flex items-center gap-1.5 rounded-lg px-3 py-2.5 text-xs text-slate-600 hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                      >
                        <PencilIcon className="size-4" /> Edit
                      </button>
                      <button
                        disabled={hasDraft || loading}
                        onClick={() => setSchedulerId(gen._id)}
                        className="flex-1 bg-slate-100 hover:bg-red-500 hover:text-white text-slate-600 text-xs py-2.5 rounded-lg transition-all disabled:opacity-40"
                      >
                        Schedule post
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
          {generations.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-2">
              <div className="size-12 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                <Wand2Icon className="size-6" />
              </div>
              <p className="text-slate-400 text-sm">
                NO content generated yet. Try generating some content using the
                Ai.
              </p>
            </div>
          )}
        </div>
      </div>
      {/* Scheduler Modal*/}
      {activeScheduler && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
            {/* Fixed Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-slate-900 font-semibold text-lg">
                Schedule Generation
              </h3>

              <button
                aria-label="Close scheduler"
                disabled={saving || scheduling}
                onClick={() => {
                  setEditingId(null);
                  setImageDraft(null);
                  setSchedulerId(null);
                }}
                className="p-2 rounded-full hover:bg-slate-200 transition-colors"
              >
                <XIcon className="size-5 text-slate-700" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="p-3 sm:p-6 space-y-4">
              <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 border border-slate-100">
                <p className="text-slate-800 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
                  {activeScheduler.prompt}
                </p>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 border border-slate-100 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-medium text-slate-700">Generated content</h4>
                  <div className="flex items-center gap-2 text-sm">
                    {editingPreview && (
                      <button
                        disabled={saving}
                        onClick={() => setEditingId(null)}
                        className="text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      disabled={scheduling || saving || !!imageDraft || (editingPreview && !draft.trim())}
                      onClick={() => {
                        if (editingPreview) return saveGeneration();
                        setDraft(activeScheduler.content);
                        setEditingId(activeScheduler._id);
                      }}
                      className="flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-white hover:bg-red-600 disabled:opacity-50"
                    >
                      {!editingPreview && <PencilIcon className="size-4" />}
                      {editingPreview ? (saving ? "Saving…" : "Save") : "Edit"}
                    </button>
                  </div>
                </div>
                {editingPreview ? (
                  <textarea
                    autoFocus
                    aria-label="Generated content"
                    rows={10}
                    disabled={saving}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-800 focus:outline-red-400"
                  />
                ) : (
                  <p className="text-slate-800 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
                    {activeScheduler.content}
                  </p>
                )}

                {renderImage(activeScheduler, true)}
              </div>
            </div>
            <div className="p-4 sm:p-6 bg-slate-50/50 border-t border-slate-100 space-y-5">
              {/* options */}
              <div className="space-y-6">
                <div>
                  <label className="block text-xs text-slate-600 uppercase tracking-widest mb-4">
                    Select Channels
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {PLATFORMS.map((p) => {
                      const active = selectedPlatforms.includes(p.id);
                      const isConnected = connectedPlatforms.includes(p.id);

                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={!isConnected}
                          title={
                            isConnected ? p.name : `${p.name} is not connected`
                          }
                          onClick={() => {
                            if (!isConnected) return;

                            setSelectedPlatforms((prev) =>
                              prev.includes(p.id)
                                ? prev.filter((x) => x !== p.id)
                                : [...prev, p.id],
                            );
                          }}
                          className={`p-2.5 rounded-md border text-xs transition-all ${
                            !isConnected
                              ? "bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed opacity-90"
                              : active
                                ? "bg-red-500 text-white border-red-500"
                                : "bg-white border-slate-200 hover:border-slate-300 text-slate-400"
                          }`}
                        >
                          <p.icon className="size-4.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="relative">
                    <CalendarIcon className="size-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-md  text-slate-900 text-sm focus:outline-none transition-all"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                    />
                  </div>
                  <div className="relative">
                    <ClockIcon className="size-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="time"
                      className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-md  text-slate-900 text-sm focus:outline-none transition-all"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <button
                onClick={handleSchedule}
                disabled={scheduling || hasDraft}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-md bg-slate-200 text-slate-700 hover:bg-red-500 hover:text-white transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {scheduling ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  <TimerIcon className="size-4" />
                )}
                {scheduling ? "Scheduling..." : "Schedule post"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AiComposer;
