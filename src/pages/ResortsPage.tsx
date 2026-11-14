import React from 'react';
import { ResortExplorer } from '../components/ResortExplorer';
import { Resort, SearchCriteria } from '../types';
import { MapPin, ShieldCheck, Star, Sparkles, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';

interface ResortsPageProps {
  resorts: Resort[];
  onSelectResort: (resort: Resort) => void;
  onRequestStay: (resort: Resort) => void;
  initialFilter?: SearchCriteria;
}

export const ResortsPage: React.FC<ResortsPageProps> = ({
  resorts,
  onSelectResort,
  onRequestStay,
  initialFilter
}) => {
  return (
    <div className="bg-neutral-50 min-h-screen">
      {/* Page Header Banner */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white py-16 sm:py-20 border-b border-slate-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              <Link to="/" className="hover:underline text-neutral-400">Home</Link>
              <span>/</span>
              <span className="text-emerald-400">Resorts Directory</span>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-500/20 text-emerald-300 rounded-full text-xs font-bold uppercase tracking-wider border border-emerald-500/30">
              <Building2 className="w-3.5 h-3.5" />
              <span>1,000+ Partner Resorts · 195 Countries</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Verified 4-Star & 5-Star Luxury Holiday Resorts
            </h1>

            <p className="text-sm sm:text-base text-neutral-300 font-light leading-relaxed">
              Discover certified beachfront villas, misty hill-station chalets, royal heritage palaces, and international island lagoons all eligible for your membership room entitlements.
            </p>

            <div className="pt-2 flex flex-wrap gap-4 text-xs text-neutral-300">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>100% Quality Audited</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                <span>Complimentary Breakfast Included</span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#4ade80]" />
                <span>Domestic & Global Destinations</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Explorer Component */}
      <ResortExplorer
        resorts={resorts}
        onSelectResort={onSelectResort}
        onRequestStay={onRequestStay}
        initialFilter={initialFilter}
      />
    </div>
  );
};
