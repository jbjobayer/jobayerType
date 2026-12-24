import React from 'react';
import { X, BookOpenCheck } from 'lucide-react';

interface BccRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const BccRulesModal: React.FC<BccRulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="BCC ও অন্যান্য ল্যাব পরীক্ষার ভুলের মূল কারণসমূহ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <BookOpenCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                BCC ও অন্যান্য ল্যাব পরীক্ষায় আপনার ফেল হওয়ার মূল কারণগুলো
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                পরীক্ষা দিন ট্যাবে নিচের ৯টি নিয়ম অনুযায়ী স্বয়ংক্রিয়ভাবে ভুল নির্ণয় করা হয় (৫%+ ভুল হলে FAIL)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 space-y-1.5 leading-relaxed">
            <div className="font-bold text-rose-700 dark:text-rose-400">
              কড়াকড়ি ৫% ভুলের হিসাব (Character with Space নিয়ম):
            </div>
            <p>
              ১. প্রথমে মোট টাইপ করা ক্যারেক্টার (স্পেসসহ) এর <strong>৫%</strong> সীমা বের করা হয় — যেমন <strong>৬০৩</strong> ক্যারেক্টারের ৫% হলো সর্বোচ্চ <strong>৩০টি</strong> ক্যারেক্টার। ৫% বা তার বেশি হলেই <strong>FAIL</strong>।
            </p>
            <p>
              ২. একটি শব্দের ভেতর <strong>১টি অক্ষর ভুল করলেও</strong> স্পেসসহ ওই <strong>পুরো শব্দের সব অক্ষর</strong> ভুল হিসেবে কাটা হয় — যেমন <strong>&lsquo;ইসলামাবাদ&rsquo;</strong> (স্পেসসহ ১০ অক্ষর) ভুল হলে একসাথে ১০ অক্ষর কাটা যাবে; এমন ৩টি ভুল হলেই ৩০ অক্ষরের সীমা শেষ।
            </p>
            <p>
              ৩. দাড়ি বা কমার পর স্পেস না দেওয়া, অতিরিক্ত স্পেস, কমা ভুল বা শব্দ বাদ গেলেও সেটি সঙ্গে সঙ্গে ভুল হিসেবে ধরা হয়।
            </p>
          </div>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-2.5 px-3 font-bold w-[31%]">মূল শব্দ / অনুচ্ছেদ</th>
                  <th className="py-2.5 px-3 font-bold w-[34%]">বিন্যাস (ভুল হিসেবে ধরা)</th>
                  <th className="py-2.5 px-3 font-bold w-[35%]">বিশ্লেষণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {/* 1. Word split */}
                <tr className="bg-white dark:bg-slate-900">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Transport
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-red-600 dark:text-red-400 font-medium">
                    Trans Port
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    একটি শব্দকে ভেঙে দুইটি শব্দে রূপান্তর করার কারণে
                  </td>
                </tr>

                {/* 2. Missing space after comma */}
                <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    27, December My Birthday
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    <span className="text-red-600 dark:text-red-400 font-medium">27,December</span> My Birthday
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    27, এর পরে স্পেস দিয়ে December লেখা ছিল কিন্তু স্পেস না দেওয়ার কারণে
                  </td>
                </tr>

                {/* 3. Double space */}
                <tr className="bg-white dark:bg-slate-900">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Bangladesh is a country
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Bangladesh
                    <span className="inline-flex items-center px-1 mx-0.5 rounded bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-mono text-[10px] leading-none align-middle">
                      ␣␣
                    </span>
                    <span className="text-red-600 dark:text-red-400 font-medium">is a country</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    is লেখার সামনে ডাবল/একাধিক স্পেস পড়ার কারণে
                  </td>
                </tr>

                {/* 4. Space before comma */}
                <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Bangladesh,
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-red-600 dark:text-red-400 font-medium">
                    Bangladesh ,
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    শব্দের সাথে কমা/যতিচিহ্ন না দিয়ে স্পেস দিয়ে লেখার কারণে
                  </td>
                </tr>

                {/* 5. Hyphen split */}
                <tr className="bg-white dark:bg-slate-900">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Boy-Girl
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-red-600 dark:text-red-400 font-medium">
                    Boy- Girl
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    যেকোনো হাইফেন যুক্ত শব্দকে ভেঙে লেখার কারণে
                  </td>
                </tr>

                {/* 6. Skip */}
                <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Bangladesh is a country
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    Bangladesh is <span className="text-red-600 dark:text-red-400 font-medium">country</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    এখানে &lsquo;a&rsquo; শব্দ Skip বা বাদ দেওয়ার কারণে
                  </td>
                </tr>

                {/* 7. Duplicate / Extra */}
                <tr className="bg-white dark:bg-slate-900">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    He is a student
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100">
                    He is <span className="text-red-600 dark:text-red-400 font-medium">is</span> a student
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    এখানে is শব্দ দুই বার ব্যবহার বা অতিরিক্ত শব্দ হিসেবে লেখার কারণে
                  </td>
                </tr>

                {/* 8. One paragraph split into two */}
                <tr className="bg-slate-50/70 dark:bg-slate-900/50 align-top">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100 leading-relaxed">
                    Trade and commerce activities are carried out by producing goods. And by supplying them from one place to another.
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] leading-relaxed space-y-2">
                    <div className="text-slate-900 dark:text-slate-100">
                      Trade and commerce activities are carried out by producing goods.
                    </div>
                    <div className="text-red-600 dark:text-red-400 font-medium">
                      And by supplying them from one place to another.
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    এখানে এক প্যারার অনুচ্ছেদকে দুই প্যারায় লেখার কারণে
                  </td>
                </tr>

                {/* 9. Two paragraphs merged into one */}
                <tr className="bg-white dark:bg-slate-900 align-top">
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] text-slate-900 dark:text-slate-100 leading-relaxed space-y-2">
                    <div>
                      Trade and commerce activities are carried out by producing goods.
                    </div>
                    <div>
                      And by supplying them from one place to another.
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-[Georgia,Cambria,'Times_New_Roman',serif] leading-relaxed text-slate-900 dark:text-slate-100">
                    Trade and commerce activities are carried out by producing goods.{' '}
                    <span className="text-red-600 dark:text-red-400 font-medium">
                      And by supplying them from one place to another.
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    এখানে দুটি প্যারায় লেখা অনুচ্ছেদকে এক প্যারায় লেখার কারণে
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            বুঝেছি
          </button>
        </div>
      </div>
    </div>
  );
};
