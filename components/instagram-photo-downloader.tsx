"use client";

import { ArrowRight, Download, Images, Loader2, X } from "lucide-react";
import { useMemo, useRef, useEffect, useId, useState, type FormEvent } from "react";

import { cn } from "@/lib/cn";

/** Kept in sync with MAX_ZIP_IMAGES in lib/image-policy.ts. */
const MAX_ZIP_IMAGES = 10;

interface PhotoItem {
  index: number;
  kind: "image" | "video";
  url: string;
  download: string;
  width: number | null;
  height: number | null;
}

interface PhotoPostResponse {
  ok: true;
  post: {
    id: string;
    title: string;
    author: string;
    thumbnail: string | null;
    canonicalUrl: string;
    isCarousel: boolean;
    items: PhotoItem[];
  };
}

interface PhotoErrorResponse {
  ok: false;
  error: { code: string; message: string; hint?: string };
}

/**
 * Instagram photo / carousel tool.
 *
 * Photo posts and carousels have no video stream, so the video downloader
 * refuses them correctly. This panel resolves the post, lists every slide in
 * order, saves single photos or mixed-media items one file at a time, and
 * offers a bounded ZIP of the selected photos through a plain download link
 * (the browser's own download manager handles the transfer).
 */
export function InstagramPhotoDownloader({ initialUrl = "" }: { initialUrl?: string } = {}) {
  const [input, setInput] = useState(initialUrl);
  const fieldId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!initialUrl) return;
    const timer = window.setTimeout(() => formRef.current?.requestSubmit(), 0);
    return () => window.clearTimeout(timer);
  }, [initialUrl]);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [post, setPost] = useState<PhotoPostResponse["post"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const imageItems = useMemo(
    () => (post ? post.items.filter((item) => item.kind === "image") : []),
    [post],
  );

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("idle");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = input.trim();
    if (!url || status === "loading") return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("loading");
    setError(null);
    setPost(null);
    setSelected([]);

    try {
      const response = await fetch("/api/instagram/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });
      const payload = (await response.json()) as PhotoPostResponse | PhotoErrorResponse;
      if (controller.signal.aborted) return;

      if (!response.ok || !payload.ok) {
        const failure = payload as PhotoErrorResponse;
        setError(
          [failure.error?.message, failure.error?.hint].filter(Boolean).join(" ") ||
            "Couldn't load that Instagram post.",
        );
        setStatus("error");
        return;
      }

      setPost(payload.post);
      setSelected(
        payload.post.items
          .filter((item) => item.kind === "image")
          .slice(0, MAX_ZIP_IMAGES)
          .map((item) => item.index),
      );
      setStatus("success");
    } catch (failure) {
      if (controller.signal.aborted || (failure instanceof DOMException && failure.name === "AbortError")) {
        setStatus("idle");
        return;
      }
      setError("The request failed. Check your connection and try again.");
      setStatus("error");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function toggle(index: number) {
    setSelected((previous) => {
      if (previous.includes(index)) return previous.filter((value) => value !== index);
      if (previous.length >= MAX_ZIP_IMAGES) return previous;
      return [...previous, index];
    });
  }

  const loading = status === "loading";
  const selectedImages = [...selected].sort((a, b) => a - b);
  const zipHref =
    post && selectedImages.length > 0
      ? `/api/instagram/zip?${new URLSearchParams({
          url: post.canonicalUrl,
          i: selectedImages.join(","),
        }).toString()}`
      : null;

  return (
    <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-4 sm:p-5">
      <form ref={formRef} onSubmit={handleSubmit}>
        <label htmlFor={fieldId} className="text-sm font-semibold tracking-tight">
          Save Instagram photos and carousels
        </label>
        <div className="field mt-2 flex h-[54px] items-center gap-2 rounded-xl px-3">
          <Images className="size-4 shrink-0 text-[var(--text-3)]" aria-hidden="true" />
          <input
            id={fieldId}
            name="url"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            disabled={loading}
            value={input}
            onChange={(event) => { setInput(event.target.value); setPost(null); setError(null); setStatus("idle"); }}
            placeholder="https://www.instagram.com/p/…"
            className="h-11 min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:font-normal placeholder:text-[var(--text-3)] disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
        <p className="mt-2 text-sm text-[var(--text-3)]">
          Photo posts and carousels only — each slide is saved as its own image file, or
          up to {MAX_ZIP_IMAGES} selected photos in one ZIP.
        </p>

        <div className="mt-3 flex gap-2">
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className={cn(
              "btn btn-primary tool-cta group h-[54px] min-w-0 flex-1 gap-2.5 px-5 text-base font-semibold tracking-tight",
              loading && "opacity-70",
            )}
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Loading photos…
              </>
            ) : (
              <>
                <Images className="size-4" />
                Show the photos
                <ArrowRight className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
              </>
            )}
          </button>
          {loading ? (
            <button
              type="button"
              onClick={cancel}
              className="btn btn-secondary h-[54px] shrink-0 gap-2 px-4 text-sm"
            >
              <X className="size-4" />
              Cancel
            </button>
          ) : null}
        </div>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[var(--err)]/35 bg-[var(--err-soft)] px-3 py-2 text-sm text-[var(--err)]"
        >
          {error}
        </p>
      ) : null}

      {post ? (
        <div className="mt-5 border-t border-[var(--line)] pt-4">
          <div className="flex items-start gap-3">
            {post.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={post.thumbnail}
                alt=""
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="size-16 shrink-0 rounded-xl border border-[var(--glass-border)] object-cover"
              />
            ) : null}
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight">
                {post.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-2)]">@{post.author}</p>
              <p className="mt-1 text-xs text-[var(--text-3)]">
                {post.items.length} {post.items.length === 1 ? "item" : "items"}
                {imageItems.length > 0
                  ? ` · ${imageItems.length} ${imageItems.length === 1 ? "photo" : "photos"}`
                  : ""}
              </p>
            </div>
          </div>

          <p className="my-3 text-sm text-[var(--text-2)]">On iPhone, open the saved image in Files and tap Share → Save Image. On Android, check Files → Downloads. Photos save separately from sound.</p>
          <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {post.items.map((item) => {
              const selectedImage = item.kind === "image" && selected.includes(item.index);
              return (
                <li key={item.index} className="min-w-0">
                  <div
                    className={cn(
                      "bento-card flex flex-col gap-2 p-2",
                      selectedImage && "ring-1 ring-[var(--accent-text)]",
                    )}
                  >
                    <div className="relative">
                      {item.kind === "video" ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="aspect-square w-full rounded-lg bg-[var(--bg-sunken)] object-cover"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.url}
                          alt={`Photo ${item.index}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          className="aspect-square w-full rounded-lg bg-[var(--bg-sunken)] object-cover"
                        />
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                        {item.kind === "video" ? "Video" : `Photo ${item.index}`}
                      </span>
                      {item.kind === "image" ? (
                        <label className="absolute right-1.5 top-1.5 flex size-7 cursor-pointer items-center justify-center rounded-md bg-black/65">
                          <input
                            type="checkbox"
                            checked={selectedImage}
                            onChange={() => toggle(item.index)}
                            aria-label={`Include photo ${item.index} in the ZIP`}
                            className="size-4 accent-[var(--accent-text)]"
                          />
                        </label>
                      ) : null}
                    </div>
                    <a
                      href={item.download}
                      className="flex items-center justify-between gap-2 px-1 pb-1 text-xs font-semibold"
                    >
                      Save {item.kind === "video" ? "video" : `photo ${item.index}`}
                      <ArrowRight className="size-3.5 shrink-0 text-[var(--text-3)]" />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>

          {imageItems.length > 1 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  setSelected(imageItems.slice(0, MAX_ZIP_IMAGES).map((item) => item.index))
                }
                className="btn btn-secondary h-9 px-3 text-xs"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => setSelected([])}
                className="btn btn-secondary h-9 px-3 text-xs"
              >
                Clear
              </button>
              <span className="text-[var(--text-3)]">
                {selected.length} of {imageItems.length} selected (max {MAX_ZIP_IMAGES})
              </span>
            </div>
          ) : null}

          {zipHref ? (
            <a href={zipHref} className="btn btn-primary mt-3 h-11 w-full gap-2 px-4 text-sm">
              <Download className="size-4" />
              Download {selected.length === imageItems.length ? "all photos" : `${selected.length} selected`} as ZIP
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
