
import React from 'react';
import { CapturedPhoto } from '../types';

interface PhotoFrameProps {
  photo: CapturedPhoto;
  size?: 'sm' | 'md' | 'lg';
}

const PhotoFrame: React.FC<PhotoFrameProps> = ({ photo, size = 'md' }) => {
  const containerClass = size === 'sm' ? 'p-2 pb-8' : 'p-6 pb-20';
  const textClass = size === 'sm' ? 'text-[6px]' : 'text-[10px]';
  const stampClass = size === 'sm' ? 'text-[8px]' : 'text-[14px]';

  const dateObj = new Date();
  const yearShort = dateObj.getFullYear().toString().slice(-2);
  const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
  const day = dateObj.getDate().toString().padStart(2, '0');
  const dateStamp = `'${yearShort} ${month} ${day}`;

  return (
    <div className={`bg-white inline-block transform ${containerClass} border border-neutral-50 shadow-md rounded-[1px] relative w-full overflow-hidden transition-all duration-300`}>
      <div className="absolute top-1 left-2 text-[5px] font-black text-neutral-200 tracking-widest uppercase">PRO SPEC</div>
      
      <div className="relative overflow-hidden bg-neutral-50 aspect-[4/5]">
        <img 
          src={photo.dataUrl} 
          alt="Archive"
          className="w-full h-full object-cover"
          style={{ filter: photo.filter.cssFilter }}
        />
        
        <div 
          className={`absolute bottom-2 right-2 text-[#ff7b00] font-black drop-shadow-md tracking-widest ${stampClass}`}
          style={{ fontFamily: "'JetBrains Mono', monospace", opacity: 0.8 }}
        >
          {dateStamp}
        </div>

        {photo.hasLightLeak && (
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-rose-500/10 to-transparent mix-blend-screen opacity-50" />
        )}
      </div>
      
      <div className="mt-3 flex flex-col gap-1 border-t border-neutral-50 pt-2">
         <span className={`font-black text-neutral-900 tracking-tighter ${textClass} uppercase leading-none`}>{photo.filter.name}</span>
         <span className="text-[5px] text-neutral-300 font-bold uppercase tracking-[0.1em]">STUDIO UNIT ARCHIVE</span>
      </div>
    </div>
  );
};

export default PhotoFrame;
