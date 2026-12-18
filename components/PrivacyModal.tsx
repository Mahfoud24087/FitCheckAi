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
              <p className="font-semibold text-gray-900">1. Explicit 18+ Consent Rule</p>
              <p>
                You must have explicit consent from every person whose image you upload or process. Images of minors (under 18) are strictly prohibited.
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
              <p className="font-semibold text-gray-900">3. 24-Hour Ephemeral Image Policy</p>
              <p>
                Uploaded photos and Clothsy AI try-on outputs use temporary 24-hour IDs/URLs. Test history and source labels are saved locally in your browser only.
              </p>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-xl bg-gray-50 p-3">
            <Lock className="h-4 w-4 shrink-0 text-[#6D28D9]" />
            <div>
              <p className="font-semibold text-gray-900">4. Server-Side API & Credit Rules</p>
              <p>
                Your Clothsy AI API key stays strictly on the server. Each tested garment uses 1 Clothsy credit; failed generations are automatically refunded by Clothsy.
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
