import { useState } from 'react';
import { ExternalLink, Play, VideoOff } from 'lucide-react';
import { parseApprovedVideoUrl } from '../utils/video';

interface ApprovedVideoPlayerProps {
  approvedVideoUrl?: string;
  videoTitle?: string;
  productName: string;
  isDemoGuide?: boolean;
  compact?: boolean;
}

export function ApprovedVideoPlayer({
  approvedVideoUrl,
  videoTitle,
  productName,
  isDemoGuide = true,
  compact = false,
}: ApprovedVideoPlayerProps) {
  const [playerOpen, setPlayerOpen] = useState(false);

  const parsed = parseApprovedVideoUrl(approvedVideoUrl);

  if (!parsed || parsed === 'INVALID') {
    return (
      <div
        className={`rounded-xl border border-dashed border-[#D8D4CC] bg-[#FAF8F5] ${
          compact ? 'p-4' : 'p-5'
        } flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#EFECE6] text-[#5C6268] inline-flex items-center justify-center shrink-0">
            <VideoOff className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#181A1B]">
              Video coming soon
            </p>
            <p className="text-xs text-[#5C6268] leading-relaxed mt-0.5">
              {videoTitle ? `${videoTitle} — ` : ''}
              No short how-to video is uploaded yet for {productName}. Step-by-step
              usage, care, and safety notes are available below.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-medium text-[#5C6268] bg-white border border-[#E7E4DE] px-2.5 py-1 rounded-md self-start sm:self-center whitespace-nowrap shrink-0">
          {isDemoGuide ? 'On-Demand Video Slot' : 'Pending Video'}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E7E4DE] bg-[#FAF8F5] overflow-hidden">
      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#15573E]">
            On-Demand {parsed.provider} Video · Plays Only When Clicked
          </p>
          <p className="text-sm font-semibold text-[#181A1B] mt-0.5 truncate">
            {videoTitle || `${productName} — How to Use Video`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPlayerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15573E] hover:bg-[#0F402D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{playerOpen ? 'Hide Video' : 'Watch Video'}</span>
          </button>
          <a
            href={parsed.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#374151] bg-white border border-[#D8D4CC] hover:border-[#181A1B] rounded-lg transition-colors whitespace-nowrap"
          >
            <span>Open on {parsed.provider}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {playerOpen && (
        <div className="border-t border-[#E7E4DE] bg-[#181A1B]">
          <div className="aspect-video w-full">
            <iframe
              src={parsed.embedUrl}
              title={videoTitle || `${productName} How to Use Video`}
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
}
