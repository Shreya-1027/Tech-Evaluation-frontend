import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAppTheme } from '../context/ThemeContext';

interface LoginIllustrationProps {
  compact?: boolean;
}

/**
 * Custom multi-layered animated SVG workplace illustration representing
 * technical evaluation management and workflow automation.
 * Dynamically responds to Light/Dark modes and active glossy theme presets.
 */
export const LoginIllustration: React.FC<LoginIllustrationProps> = ({ compact = false }) => {
  const prefersReduced = useReducedMotion();
  const animateProps = !prefersReduced;
  const { mode, tokens } = useAppTheme();
  const isDark = mode === 'dark';

  const cardFill = tokens.cardBg;
  const cardStroke = tokens.border;
  const subtleFill = tokens.subtleBg;
  const inkMain = tokens.textPrimary;
  const inkMuted = tokens.textSecondary;
  const accentPrimary = tokens.primarySolid;
  const accentDark = tokens.primaryDark;
  const accentInk = tokens.primary;
  const accentSecondary = tokens.secondary;
  const accentSoft = tokens.secondarySoft;
  const successColor = tokens.success;
  const successBg = isDark ? 'rgba(29, 122, 76, 0.28)' : 'rgba(224, 242, 232, 0.92)';
  const pendingColor = tokens.pending;
  const pendingBg = isDark ? '#352D18' : '#FAF3DC';
  const ambientCircle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(184,159,130,0.22)';
  const floorShadow = isDark ? 'rgba(0,0,0,0.28)' : 'rgba(90,76,74,0.14)';

  return (
    <div className={`w-full flex items-center justify-center select-none ${compact ? 'max-w-[340px]' : 'max-w-[600px]'}`}>
      <svg
        viewBox="0 0 720 580"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto motion-svg-animated"
        role="img"
        aria-label="Animated workplace illustration showing technical evaluation workflow"
      >
        <defs>
          <clipPath id="monitorScreenClip">
            <rect x="218" y="218" width="212" height="124" rx="6" />
          </clipPath>
          <linearGradient id="glossyRosewood" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentInk} />
            <stop offset="55%" stopColor={accentPrimary} />
            <stop offset="100%" stopColor={accentDark} />
          </linearGradient>
          <linearGradient id="glossyDarkDesk" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2A2227" />
            <stop offset="50%" stopColor="#1E181C" />
            <stop offset="100%" stopColor="#2C2329" />
          </linearGradient>
          <linearGradient id="glossyBronze" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentSecondary} />
            <stop offset="100%" stopColor={tokens.chartPalette[7]} />
          </linearGradient>
          <linearGradient id="glossySlateSuccess" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={successColor} />
            <stop offset="100%" stopColor={accentDark} />
          </linearGradient>
          <linearGradient id="glossyShine" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="125%">
            <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000000" floodOpacity={isDark ? '0.35' : '0.1'} />
          </filter>
        </defs>

        {/* 12. Subtle background office elements with independent slow motion */}
        <g opacity="0.85">
          <ellipse cx="360" cy="488" rx="285" ry="26" fill={floorShadow} />
          <motion.circle
            cx="120"
            cy="145"
            r="46"
            fill={ambientCircle}
            animate={animateProps ? { y: [0, -6, 0], x: [0, 3, 0] } : undefined}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.circle
            cx="596"
            cy="152"
            r="34"
            fill={ambientCircle}
            animate={animateProps ? { y: [0, 7, 0], x: [0, -4, 0] } : undefined}
            transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.rect
            x="84"
            y="328"
            width="24"
            height="24"
            rx="6"
            fill={ambientCircle}
            animate={animateProps ? { rotate: [0, 12, 0], y: [0, -5, 0] } : undefined}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.circle
            cx="630"
            cy="355"
            r="14"
            fill={ambientCircle}
            animate={animateProps ? { scale: [1, 1.15, 1], y: [0, -6, 0] } : undefined}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          />
        </g>

        {/* 10. Wall Clock with slowly rotating hands */}
        <g transform="translate(556, 62)" filter="url(#cardShadow)">
          <circle cx="0" cy="0" r="32" fill={cardFill} stroke={cardStroke} strokeWidth="2.5" />
          <circle cx="0" cy="0" r="26" fill={subtleFill} />
          <line x1="0" y1="-22" x2="0" y2="-18" stroke={accentSecondary} strokeWidth="2" strokeLinecap="round" />
          <line x1="22" y1="0" x2="18" y2="0" stroke={accentSecondary} strokeWidth="2" strokeLinecap="round" />
          <line x1="0" y1="22" x2="0" y2="18" stroke={accentSecondary} strokeWidth="2" strokeLinecap="round" />
          <line x1="-22" y1="0" x2="-18" y2="0" stroke={accentSecondary} strokeWidth="2" strokeLinecap="round" />
          <motion.line
            x1="0"
            y1="0"
            x2="0"
            y2="-12"
            stroke={inkMain}
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{ originX: '0px', originY: '0px' }}
            animate={animateProps ? { rotate: [0, 360] } : undefined}
            transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
          />
          <motion.line
            x1="0"
            y1="0"
            x2="14"
            y2="-4"
            stroke={accentInk}
            strokeWidth="2"
            strokeLinecap="round"
            style={{ originX: '0px', originY: '0px' }}
            animate={animateProps ? { rotate: [0, 360] } : undefined}
            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
          />
          <circle cx="0" cy="0" r="3" fill={accentInk} />
        </g>

        {/* 6. Calendar & Scheduling Widget (Top Left Floating Panel) */}
        <g transform="translate(76, 68)" filter="url(#cardShadow)">
          <rect x="0" y="0" width="136" height="114" rx="10" fill={cardFill} stroke={cardStroke} strokeWidth="1.5" />
          <rect x="0" y="0" width="136" height="28" rx="10" fill="url(#glossyRosewood)" />
          <rect x="0" y="18" width="136" height="10" fill="url(#glossyRosewood)" />
          <rect x="0" y="0" width="136" height="14" rx="10" fill="url(#glossyShine)" />
          <circle cx="26" cy="14" r="3.5" fill="#EFE8E6" />
          <circle cx="110" cy="14" r="3.5" fill="#EFE8E6" />
          <rect x="44" y="10" width="48" height="7" rx="3.5" fill="#E8DDD9" />
          {[0, 1, 2, 3].map((row) =>
            [0, 1, 2, 3, 4].map((col) => {
              const idx = row * 5 + col;
              const cx = 15 + col * 22;
              const cy = 40 + row * 17;
              const isHighlightedA = idx === 6;
              const isHighlightedB = idx === 8;
              const isHighlightedC = idx === 13;
              return (
                <g key={`${row}-${col}`}>
                  <rect x={cx} y={cy} width="16" height="12" rx="3" fill={subtleFill} />
                  {(isHighlightedA || isHighlightedB || isHighlightedC) && (
                    <motion.rect
                      x={cx}
                      y={cy}
                      width="16"
                      height="12"
                      rx="3"
                      fill={isHighlightedB ? pendingColor : accentPrimary}
                      animate={animateProps ? { opacity: [0.15, 1, 1, 0.15] } : { opacity: 1 }}
                      transition={{
                        duration: 12,
                        times: isHighlightedA
                          ? [0, 0.15, 0.45, 0.6]
                          : isHighlightedB
                          ? [0.2, 0.35, 0.7, 0.85]
                          : [0.45, 0.6, 0.9, 1],
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                    />
                  )}
                </g>
              );
            })
          )}
        </g>

        {/* 4. Candidate Profile Cards */}
        <motion.g
          transform="translate(64, 212)"
          filter="url(#cardShadow)"
          animate={animateProps ? { y: [0, -8, 0] } : undefined}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="0" y="0" width="132" height="76" rx="10" fill={cardFill} stroke={cardStroke} strokeWidth="1.5" />
          <circle cx="24" cy="24" r="12" fill={accentSoft} />
          <circle cx="24" cy="21" r="4.5" fill={accentInk} />
          <path d="M16 32 C16 27, 32 27, 32 32" fill={accentInk} />
          <rect x="44" y="16" width="68" height="7" rx="3.5" fill={inkMain} />
          <rect x="44" y="28" width="46" height="5" rx="2.5" fill={accentSecondary} />
          <rect x="14" y="48" width="38" height="14" rx="4" fill={subtleFill} />
          <rect x="57" y="48" width="42" height="14" rx="4" fill={subtleFill} />
          <motion.circle
            cx="114"
            cy="55"
            r="5"
            fill={successColor}
            animate={animateProps ? { scale: [0.85, 1.15, 0.85] } : undefined}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.g>

        {/* Secondary Candidate Card */}
        <motion.g
          transform="translate(86, 304)"
          filter="url(#cardShadow)"
          animate={animateProps ? { y: [0, 6, 0], x: [0, 4, 0] } : undefined}
          transition={{ duration: 7.5, delay: 0.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="0" y="0" width="118" height="58" rx="9" fill={cardFill} stroke={cardStroke} strokeWidth="1.5" />
          <circle cx="20" cy="22" r="9" fill={successBg} />
          <rect x="36" y="16" width="64" height="6" rx="3" fill={inkMain} opacity="0.82" />
          <rect x="36" y="27" width="42" height="5" rx="2.5" fill={inkMuted} opacity="0.65" />
          <rect x="14" y="40" width="88" height="6" rx="3" fill={accentSoft} />
          <motion.rect
            x="14"
            y="40"
            width="58"
            height="6"
            rx="3"
            fill="url(#glossyRosewood)"
            animate={animateProps ? { width: [24, 72, 24] } : undefined}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.g>

        {/* 5. Evaluation Checklist Card (Top Center) */}
        <g transform="translate(248, 54)" filter="url(#cardShadow)">
          <rect x="0" y="0" width="160" height="106" rx="10" fill={cardFill} stroke={cardStroke} strokeWidth="1.5" />
          <rect x="16" y="14" width="76" height="7" rx="3.5" fill="url(#glossyRosewood)" />
          {[0, 1, 2].map((i) => {
            const yPos = 34 + i * 22;
            const startT = i * 0.22;
            return (
              <g key={i} transform={`translate(16, ${yPos})`}>
                <rect x="0" y="0" width="14" height="14" rx="4" fill={subtleFill} stroke={accentSecondary} strokeWidth="1.2" />
                <motion.path
                  d="M3.5 7 L6 9.5 L10.5 4.5"
                  stroke={successColor}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  animate={
                    animateProps
                      ? { pathLength: [0, 1, 1, 0], opacity: [0, 1, 1, 0] }
                      : { pathLength: 1, opacity: 1 }
                  }
                  transition={{
                    duration: 12,
                    times: [startT, startT + 0.1, 0.85, 0.95],
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                />
                <rect x="22" y="3" width={88 - i * 12} height="7" rx="3.5" fill={inkMain} opacity="0.72" />
              </g>
            );
          })}
        </g>

        {/* 7. Notification Icons */}
        <motion.g
          transform="translate(432, 62)"
          filter="url(#cardShadow)"
          animate={
            animateProps
              ? { y: [0, -8, -4, 0], opacity: [0.3, 1, 1, 0.3], scale: [0.92, 1.04, 1, 0.92] }
              : undefined
          }
          transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="0" y="0" width="44" height="44" rx="12" fill="url(#glossyRosewood)" />
          <rect x="0" y="0" width="44" height="20" rx="12" fill="url(#glossyShine)" />
          <path
            d="M22 12 C18.5 12 16 14.5 16 18 V23 L14 26 H30 L28 23 V18 C28 14.5 25.5 12 22 12 Z"
            fill="#FFFFFF"
          />
          <circle cx="22" cy="28.5" r="2.2" fill="#FFFFFF" />
          <circle cx="33" cy="11" r="5.5" fill={pendingColor} stroke="#FFFFFF" strokeWidth="1.5" />
        </motion.g>

        {/* 8. Approval Card (Pending Gold -> Approved Ocean-Slate Checkmark) */}
        <g transform="translate(504, 150)" filter="url(#cardShadow)">
          <rect x="0" y="0" width="152" height="84" rx="10" fill={cardFill} stroke={cardStroke} strokeWidth="1.5" />
          <rect x="14" y="14" width="70" height="7" rx="3.5" fill={inkMain} />
          <rect x="14" y="27" width="96" height="5" rx="2.5" fill={inkMuted} opacity="0.65" />

          <motion.rect
            x="14"
            y="46"
            width="86"
            height="22"
            rx="6"
            animate={
              animateProps
                ? { fill: [pendingBg, pendingBg, successBg, successBg, pendingBg] }
                : { fill: successBg }
            }
            transition={{ duration: 12, times: [0, 0.38, 0.45, 0.88, 1], repeat: Infinity }}
          />
          <motion.circle
            cx="26"
            cy="57"
            r="4.5"
            animate={
              animateProps
                ? { fill: [pendingColor, pendingColor, successColor, successColor, pendingColor] }
                : { fill: successColor }
            }
            transition={{ duration: 12, times: [0, 0.38, 0.45, 0.88, 1], repeat: Infinity }}
          />
          <rect x="36" y="54" width="52" height="6" rx="3" fill={inkMain} opacity="0.78" />

          <motion.g
            transform="translate(124, 57)"
            animate={
              animateProps
                ? { scale: [0.4, 0.4, 1.15, 1, 1, 0.4], opacity: [0, 0, 1, 1, 1, 0] }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 12, times: [0, 0.38, 0.48, 0.54, 0.88, 0.98], repeat: Infinity }}
          >
            <circle cx="0" cy="0" r="14" fill="url(#glossySlateSuccess)" />
            <path d="M-5.5 0 L-1.5 4 L6 -4" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </motion.g>
        </g>

        {/* 9. Report Document Animation */}
        <motion.g
          transform="translate(520, 252)"
          filter="url(#cardShadow)"
          animate={animateProps ? { y: [0, -6, 0] } : undefined}
          transition={{ duration: 8, delay: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="0" y="0" width="128" height="118" rx="10" fill={cardFill} stroke={cardStroke} strokeWidth="1.5" />
          <rect x="14" y="14" width="56" height="7" rx="3.5" fill="url(#glossyRosewood)" />
          <rect x="14" y="27" width="84" height="4.5" rx="2.2" fill={accentSecondary} />
          <rect x="14" y="44" width="100" height="44" rx="6" fill={subtleFill} />
          {[0, 1, 2, 3].map((bar) => (
            <motion.rect
              key={bar}
              x={24 + bar * 21}
              y={54 + (bar % 2) * 8}
              width="12"
              height={26 - (bar % 2) * 8}
              rx="3"
              fill={bar === 2 ? accentInk : accentSecondary}
              animate={animateProps ? { scaleY: [0.35, 1, 1, 0.35] } : undefined}
              style={{ originY: '80px' }}
              transition={{ duration: 10, delay: bar * 0.25, repeat: Infinity, ease: 'easeInOut' }}
            />
          ))}
          <rect x="14" y="96" width="76" height="6" rx="3" fill={accentSoft} />
          <motion.rect
            x="14"
            y="96"
            width="76"
            height="6"
            rx="3"
            fill="url(#glossySlateSuccess)"
            animate={animateProps ? { width: [14, 76, 76, 14] } : { width: 76 }}
            transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          />
          <circle cx="106" cy="99" r="7" fill={successBg} />
          <path d="M102.5 99 L105 101.5 L109.5 96.5" stroke={successColor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>

        {/* WORKSTATION DESK (Anchored Glossy Dark Obsidian) */}
        <g>
          <rect x="135" y="382" width="450" height="14" rx="7" fill="url(#glossyDarkDesk)" />
          <rect x="135" y="382" width="450" height="4" rx="2" fill="url(#glossyShine)" />
          <rect x="172" y="396" width="12" height="90" rx="4" fill={accentDark} />
          <rect x="536" y="396" width="12" height="90" rx="4" fill={accentDark} />
          <rect x="184" y="422" width="352" height="8" fill={accentSecondary} opacity="0.32" />
        </g>

        {/* 11. Desk Sculpture / Botanical Accent in Glossy Bronze & Champagne (Zero green) */}
        <g transform="translate(506, 326)">
          <path d="M10 34 L34 34 L30 56 L14 56 Z" fill="url(#glossyRosewood)" />
          <rect x="8" y="30" width="28" height="6" rx="3" fill="#1E181C" />
          <motion.path
            d="M22 30 C12 22, 6 10, 14 4 C22 10, 22 22, 22 30 Z"
            fill={accentSecondary}
            style={{ originX: '22px', originY: '30px' }}
            animate={animateProps ? { rotate: [-4, 5, -4] } : undefined}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M22 30 C22 18, 28 6, 36 8 C38 16, 30 26, 22 30 Z"
            fill={tokens.chartPalette[3]}
            style={{ originX: '22px', originY: '30px' }}
            animate={animateProps ? { rotate: [4, -5, 4] } : undefined}
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M22 30 C18 16, 20 2, 25 0 C28 8, 26 20, 22 30 Z"
            fill="url(#glossyBronze)"
            style={{ originX: '22px', originY: '30px' }}
            animate={animateProps ? { rotate: [-2.5, 3, -2.5] } : undefined}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          />
        </g>

        {/* Coffee mug on desk */}
        <g transform="translate(174, 356)">
          <rect x="0" y="6" width="22" height="20" rx="4" fill={cardFill} stroke={accentSecondary} strokeWidth="1.5" />
          <path d="M22 10 C28 10, 28 21, 22 21" stroke={accentSecondary} strokeWidth="2" fill="none" />
          <motion.path
            d="M7 2 C5 -3, 9 -6, 7 -10"
            stroke={accentSecondary}
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
            animate={animateProps ? { y: [0, -4, 0], opacity: [0.3, 0.85, 0.3] } : undefined}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M14 2 C12 -2, 16 -5, 14 -9"
            stroke={accentSecondary}
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
            animate={animateProps ? { y: [0, -4, 0], opacity: [0.8, 0.25, 0.8] } : undefined}
            transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          />
        </g>

        {/* 3. DESKTOP MONITOR & ANIMATED SCREEN */}
        <g>
          <rect x="312" y="346" width="24" height="36" fill={inkMuted} />
          <rect x="288" y="376" width="72" height="6" rx="3" fill="#241E22" />
          <rect x="208" y="208" width="232" height="142" rx="10" fill="#241E22" />
          <rect x="218" y="218" width="212" height="124" rx="6" fill={subtleFill} />

          <g clipPath="url(#monitorScreenClip)">
            <rect x="218" y="218" width="212" height="18" fill="url(#glossyDarkDesk)" />
            <circle cx="228" cy="227" r="3" fill={accentSecondary} />
            <rect x="236" y="224" width="44" height="5" rx="2.5" fill={accentSoft} />

            <rect x="218" y="236" width="38" height="106" fill={cardStroke} opacity="0.5" />
            <rect x="224" y="244" width="26" height="5" rx="2.5" fill={accentInk} />
            <rect x="224" y="255" width="22" height="4" rx="2" fill={accentSecondary} />
            <rect x="224" y="264" width="24" height="4" rx="2" fill={accentSecondary} />
            <rect x="224" y="273" width="20" height="4" rx="2" fill={accentSecondary} />

            <motion.g
              animate={animateProps ? { y: [0, -24, 0] } : undefined}
              transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            >
              {[0, 1, 2, 3, 4].map((row) => (
                <g key={row} transform={`translate(264, ${244 + row * 22})`}>
                  <rect x="0" y="0" width="156" height="17" rx="4" fill={cardFill} stroke={cardStroke} strokeWidth="1" />
                  <circle cx="10" cy="8.5" r="3.5" fill={row % 2 === 0 ? successColor : pendingColor} />
                  <rect x="19" y="5.5" width="58" height="5" rx="2.5" fill={inkMain} opacity="0.75" />
                  <rect x="118" y="5.5" width="30" height="5" rx="2.5" fill={accentSecondary} />
                </g>
              ))}
            </motion.g>

            <rect x="256" y="324" width="174" height="18" fill={cardFill} />
            <rect x="264" y="330" width="110" height="5" rx="2.5" fill={accentSoft} />
            <motion.rect
              x="264"
              y="330"
              width="82"
              height="5"
              rx="2.5"
              fill="url(#glossyRosewood)"
              animate={animateProps ? { width: [25, 108, 25] } : { width: 82 }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.rect
              x="384"
              y="328"
              width="2.5"
              height="9"
              fill={accentInk}
              animate={animateProps ? { opacity: [1, 0, 1] } : undefined}
              transition={{ duration: 0.9, repeat: Infinity }}
            />
          </g>
        </g>

        {/* Keyboard */}
        <rect x="278" y="375" width="92" height="7" rx="3" fill="#E2D9D6" />

        {/* 1 & 2. ANCHORED PROFESSIONAL CHARACTER TYPING + BREATHING + HEAD + EYE BLINK */}
        <g transform="translate(362, 232)">
          <rect x="34" y="68" width="54" height="96" rx="14" fill="#1E181C" />
          <rect x="44" y="164" width="10" height="70" fill="#241E22" />
          <rect x="14" y="232" width="70" height="8" rx="4" fill="#241E22" />

          <path d="M2 150 L54 150 L62 184 L-12 184 Z" fill="#241E22" />

          <motion.g
            animate={animateProps ? { y: [0, -2.5, 0] } : undefined}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            {/* Glossy Rosewood Blazer */}
            <path d="M12 68 C12 58, 56 58, 60 72 L64 154 L4 154 L8 78 Z" fill="url(#glossyRosewood)" />
            <path d="M22 62 L32 78 L42 62 Z" fill="#F7F5F4" />

            <motion.g
              transform="translate(14, 6)"
              style={{ originX: '20px', originY: '52px' }}
              animate={animateProps ? { rotate: [-1.5, 2, -1.5] } : undefined}
              transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
            >
              <rect x="14" y="42" width="12" height="16" rx="5" fill="#D8A788" />
              <circle cx="20" cy="26" r="20" fill="#E4B799" />
              <path d="M0 24 C0 8, 14 2, 26 4 C36 5, 42 13, 40 24 C34 16, 16 14, 0 24 Z" fill="#241E22" />
              <motion.ellipse
                cx="11"
                cy="27"
                rx="2.1"
                ry="2.5"
                fill="#241E22"
                animate={animateProps ? { scaleY: [1, 1, 0.1, 1, 1] } : undefined}
                transition={{ duration: 4.5, times: [0, 0.45, 0.48, 0.52, 1], repeat: Infinity }}
              />
              <motion.ellipse
                cx="22"
                cy="27"
                rx="2.1"
                ry="2.5"
                fill="#241E22"
                animate={animateProps ? { scaleY: [1, 1, 0.1, 1, 1] } : undefined}
                transition={{ duration: 4.5, times: [0, 0.45, 0.48, 0.52, 1], repeat: Infinity }}
              />
              <path d="M12 36 Q16 39 20 36" stroke="#8C5B44" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </motion.g>

            {/* Back forearm & typing hand */}
            <motion.g
              style={{ originX: '18px', originY: '84px' }}
              animate={animateProps ? { rotate: [-2.5, 2.5, -1.5, 2, -2.5], y: [0, -2, 1, -1.5, 0] } : undefined}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path d="M12 84 L-16 134 L-44 136" stroke={accentDark} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <circle cx="-46" cy="136" r="5.5" fill="#E4B799" />
            </motion.g>

            {/* Front forearm & typing hand */}
            <motion.g
              style={{ originX: '44px', originY: '86px' }}
              animate={animateProps ? { rotate: [2, -3, 2.5, -2, 2], y: [0, 1.5, -2, 1, 0] } : undefined}
              transition={{ duration: 0.95, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path d="M44 86 L12 138 L-28 140" stroke={accentPrimary} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <circle cx="-30" cy="140" r="6" fill="#E4B799" />
              <motion.line
                x1="-34"
                y1="142"
                x2="-38"
                y2="145"
                stroke="#E4B799"
                strokeWidth="3"
                strokeLinecap="round"
                animate={animateProps ? { y1: [142, 144, 142], y2: [145, 147, 145] } : undefined}
                transition={{ duration: 0.35, repeat: Infinity }}
              />
            </motion.g>
          </motion.g>
        </g>
      </svg>
    </div>
  );
};
