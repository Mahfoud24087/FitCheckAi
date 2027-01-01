"use client";

import { ShieldCheck, X, Lock, Clock, UserCheck, FileText } from "lucide-react";

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PrivacyModal({ isOpen, onClose }: PrivacyModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl studio-scroll">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h3 className="text-base font-bold text-gray-900">
              Rules, Privacy & Responsible AI Policies
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-gray-600">
          <div className="flex gap-2.5 rounded-xl bg-gray-50 p-3">
            <UserCheck className="h-4 w-4 shrink-0 text-[#6D28D9]" />
            <div>
              <p className="font-semibold text-gray-900">1. Age &amp; Explicit Consent Rule (12+)</p>
              <p>
                Use only photos of people who are <strong>12 or older</strong> and agreed to it, with a parent&apos;s or guardian&apos;s permission if they are under 18. By checking the consent box, you confirm this permission is in place.
              </p>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-xl bg-gray-50 p-3">
            <FileText className="h-4 w-4 shrink-0 text-[#6D28D9]" />
            <div>
              <p className="font-semibold text-gray-900">2. Acceptable Use & Content Policy</p>
              <p>
                Do not use FitCheck AI to create deceptive, defamatory, sexually explicit, or hateful content, or to infringe anyone&apos;s intellectual property or publicity rights.
              </p>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-xl bg-gray-50 p-3">
            <Clock className="h-4 w-4 shrink-0 text-[#6D28D9]" />
            <div>
              <p className="font-semibold text-gray-900">3. 90-Day Clothsy Retention &amp; Local History</p>
              <p>
                Clothsy AI keeps uploaded photos and try-on results for <strong>90 days</strong> to check quality and to train and improve their AI — please inform the people in your photos.{" "}
                <a
                  href="https://clothsyai.fabricvton.com/photos-and-ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#6D28D9] underline"
                >
                  More on photos and AI
                </a>
                . Your FitCheck AI history snapshots are cached locally in your own browser (IndexedDB) so saved looks remain visible even after external URLs expire.
              </p>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-xl bg-gray-50 p-3">
            <Lock className="h-4 w-4 shrink-0 text-[#6D28D9]" />
            <div>
              <p className="font-semibold text-gray-900">4. Server-Side API &amp; Credit Rules</p>
              <p>
                The app&apos;s Clothsy AI API key stays strictly on the server (never exposed in the browser or public repo). One finished picture uses 1 try-on credit; failed try-ons are refunded automatically by Clothsy AI (up to 12 try-ons/minute per key).
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-[#6D28D9] py-2.5 text-xs font-semibold text-white hover:bg-violet-700"
        >
          I Understand & Agree
        </button>
      </div>
    </div>
  );
}
