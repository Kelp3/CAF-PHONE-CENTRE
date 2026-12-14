import React, { useMemo, useState } from 'react';
import { Aperture, ArrowLeftRight, Camera, Focus, Moon, Video } from 'lucide-react';
import { Product } from '../types';
import { IMG_CAMERA_MACRO } from '../data/iphoneCatalog';

interface CameraShowcaseProps {
  products: Product[];
}

type LensCapability = 'main' | 'ultrawide' | 'telephoto' | 'night' | 'portrait' | 'video';

export const CameraShowcase: React.FC<CameraShowcaseProps> = ({ products }) => {
  const releasedModels = useMemo(
    () => products.filter((p) => !p.isComingSoon),
    [products]
  );

  const [leftId, setLeftId] = useState(releasedModels[0]?.id || 'iphone-18-pro-max');
  const [rightId, setRightId] = useState(
    releasedModels.find((p) => p.id === 'iphone-15-pro-max')?.id || releasedModels[1]?.id || ''
  );
  const [activeLens, setActiveLens] = useState<LensCapability>('main');

  const leftModel = releasedModels.find((p) => p.id === leftId) || releasedModels[0];
  const rightModel = releasedModels.find((p) => p.id === rightId) || releasedModels[1];

  const lensHighlights: {
    id: LensCapability;
    label: string;
    icon: React.ReactNode;
    headline: string;
    summary: string;
  }[] = [
    {
      id: 'main',
      label: 'Main Fusion',
      icon: <Aperture className="w-4 h-4" />,
      headline: '48MP Quad-Pixel & Variable Aperture',
      summary:
        'From 12MP dual-pixel sensors on iPhone X–13 to 48MP Fusion Main and variable aperture control on iPhone 18 Pro Max for crisp low-light detail.',
    },
    {
      id: 'ultrawide',
      label: 'Ultra Wide',
      icon: <Focus className="w-4 h-4" />,
      headline: '13mm 120° Field of View & Macro',
      summary:
        'Capture sweeping Nairobi skylines and 2cm macro close-ups with 12MP–48MP Ultra Wide optics on iPhone 11 through 18 Pro Max.',
    },
    {
      id: 'telephoto',
      label: 'Telephoto',
      icon: <Camera className="w-4 h-4" />,
      headline: 'Up to 5x Optical Tetraprism Zoom',
      summary:
        'Dedicated optical telephoto lenses progress from 2x (X/11 Pro/12 Pro) and 3x (13–15 Pro) up to 5x optical zoom on 15 Pro Max, 16 Pro/Max, 17 Pro, and 18 Pro.',
    },
    {
      id: 'night',
      label: 'Night Mode',
      icon: <Moon className="w-4 h-4" />,
      headline: 'Photonic Engine & LiDAR Night Portraits',
      summary:
        'Multi-frame computational exposure combined with LiDAR depth mapping on Pro models locks focus rapidly in dim evening lighting.',
    },
    {
      id: 'portrait',
      label: 'Portrait',
      icon: <Focus className="w-4 h-4" />,
      headline: 'Next-Gen Focus & Depth Control',
      summary:
        'Shift focus between subjects after shooting and fine-tune bokeh depth smoothly from f/1.4 to f/16.',
    },
    {
      id: 'video',
      label: '4K Video',
      icon: <Video className="w-4 h-4" />,
      headline: '4K Dolby Vision up to 120 fps & ProRes',
      summary:
        'Sensor-shift OIS, Action Mode stabilization, Cinematic Mode, and ProRes Log support turn pocket hardware into studio cinema gear.',
    },
  ];

  const activeHighlight =
    lensHighlights.find((l) => l.id === activeLens) || lensHighlights[0];

  return (
    <section id="cameras" className="py-20 border-t border-white/10">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-12">
        {/* Top Interactive Macro & Lens Explorer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-white/10 bg-[#0B0F18] min-h-[340px]">
            <img
              src={IMG_CAMERA_MACRO}
              alt="Sapphire crystal triple-lens iPhone Pro camera module"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06080D] via-[#06080D]/40 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 space-y-2">
              <p className="text-xs font-medium text-[#60A5FA]">
                Optical Engineering · Sapphire Crystal Lenses
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold text-white">
                {activeHighlight.headline}
              </h2>
              <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
                {activeHighlight.summary}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0F18] p-6 space-y-6">
            <div className="space-y-2">
              <h3 className="text-xl font-semibold text-white">
                Explore iPhone Camera Systems
              </h3>
              <p className="text-sm text-slate-400">
                Inspect every rear and TrueDepth front camera capability before choosing your next
                device.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
              {lensHighlights.map((item) => {
                const selected = item.id === activeLens;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveLens(item.id)}
                    className={`flex items-center gap-2 px-3.5 py-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#2F7DFF] border-[#2F7DFF] text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:border-white/20'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#06080D] p-4 text-xs text-slate-400 space-y-1">
              <div className="font-medium text-slate-200">Verified Hardware Architecture</div>
              <p>
                All camera specifications below reflect official Apple sensor layouts, optical zoom
                ranges, and video frame rates across generations.
              </p>
            </div>
          </div>
        </div>

        {/* Visual Side-by-Side Camera Comparison Tool */}
        {leftModel && rightModel && (
          <div className="rounded-2xl border border-white/10 bg-[#0B0F18] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-[#60A5FA]">
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>Camera System Comparator</span>
                </div>
                <h3 className="text-xl font-semibold text-white">
                  Compare Any Two iPhone Cameras
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto">
                <select
                  aria-label="Select first iPhone to compare"
                  value={leftModel.id}
                  onChange={(e) => setLeftId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#2F7DFF]"
                >
                  {releasedModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.modelName} ({m.releaseYear})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select second iPhone to compare"
                  value={rightModel.id}
                  onChange={(e) => setRightId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#06080D] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#2F7DFF]"
                >
                  {releasedModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.modelName} ({m.releaseYear})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-slate-400">
                    <th className="py-3 pr-4 font-medium w-1/4">Camera Feature</th>
                    <th className="py-3 px-4 font-semibold text-white text-sm w-[37.5%]">
                      {leftModel.modelName}
                    </th>
                    <th className="py-3 pl-4 font-semibold text-white text-sm w-[37.5%]">
                      {rightModel.modelName}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-sm">
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Rear Layout</td>
                    <td className="py-3.5 px-4 text-slate-200 capitalize">
                      {leftModel.specs.cameraLayout.replace('-', ' ')}
                    </td>
                    <td className="py-3.5 pl-4 text-slate-200 capitalize">
                      {rightModel.specs.cameraLayout.replace('-', ' ')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Main Camera</td>
                    <td className="py-3.5 px-4 text-slate-200">{leftModel.specs.mainCamera}</td>
                    <td className="py-3.5 pl-4 text-slate-200">{rightModel.specs.mainCamera}</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Ultra Wide</td>
                    <td className="py-3.5 px-4 text-slate-200">
                      {leftModel.specs.ultraWideCamera}
                    </td>
                    <td className="py-3.5 pl-4 text-slate-200">
                      {rightModel.specs.ultraWideCamera}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Telephoto & Optical Zoom</td>
                    <td className="py-3.5 px-4 text-slate-200">
                      {leftModel.specs.telephotoCamera} · {leftModel.specs.opticalZoom}
                    </td>
                    <td className="py-3.5 pl-4 text-slate-200">
                      {rightModel.specs.telephotoCamera} · {rightModel.specs.opticalZoom}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Front TrueDepth</td>
                    <td className="py-3.5 px-4 text-slate-200">{leftModel.specs.frontCamera}</td>
                    <td className="py-3.5 pl-4 text-slate-200">{rightModel.specs.frontCamera}</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Night & Portrait</td>
                    <td className="py-3.5 px-4 text-slate-200">
                      {leftModel.specs.nightMode} · {leftModel.specs.portraitMode}
                    </td>
                    <td className="py-3.5 pl-4 text-slate-200">
                      {rightModel.specs.nightMode} · {rightModel.specs.portraitMode}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 text-slate-400">Video Recording</td>
                    <td className="py-3.5 px-4 text-slate-200">{leftModel.specs.videoRecording}</td>
                    <td className="py-3.5 pl-4 text-slate-200">{rightModel.specs.videoRecording}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
