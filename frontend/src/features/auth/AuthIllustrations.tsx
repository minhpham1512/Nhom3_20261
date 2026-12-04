import React from 'react'
import { useTheme } from '../theme/useTheme'

export type AuthIllustrationVariant = 'building' | 'lobby' | 'manager'

export const AuthIllustration: React.FC<{ variant?: AuthIllustrationVariant }> = ({
  variant = 'building',
}) => {
  const { theme } = useTheme()
  const accentStroke = theme === 'dark' ? '#71DDB1' : '#1A4EBA'
  const cardTextFill = theme === 'dark' ? '#0F2D6B' : '#1E2A5A'

  if (variant === 'lobby') {
    return (
      <svg
        viewBox="0 0 600 450"
        role="img"
        aria-label="Minh họa quầy lễ tân sảnh chung cư"
        className="block h-full w-full"
      >
        <path
          d="M80,250 C60,150 180,90 300,110 C420,130 520,120 545,220 C570,320 480,400 300,395 C150,390 95,340 80,250Z"
          fill="#E6EEFC"
        />
        <rect x="160" y="128" width="104" height="34" rx="8" fill="#FFFFFF" />
        <text
          x="212"
          y="151"
          textAnchor="middle"
          style={{ font: "700 15px 'Be Vietnam Pro', sans-serif", fill: '#1A4EBA' }}
        >
          bluemoon
        </text>
        <rect x="372" y="112" width="62" height="140" fill="#CFE1FD" />
        {[124, 146, 168, 190, 212].map((y) =>
          [382, 402, 420].map((x) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="10" height="12" rx="2" fill="#FFFFFF" />
          )),
        )}
        <rect x="434" y="150" width="54" height="102" fill="#DCE9FE" />
        {[162, 184, 206, 228].map((y) =>
          [444, 466].map((x) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="12" height="12" rx="2" fill="#FFFFFF" />
          )),
        )}
        <rect x="336" y="172" width="40" height="80" fill="#DCE9FE" />
        <rect x="174" y="214" width="4" height="36" fill="#1E2A5A" />
        <circle cx="176" cy="210" r="14" fill="#9DBEF8" />
        <circle cx="182" cy="118" r="11" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
        <circle cx="468" cy="150" r="13" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
        <circle cx="560" cy="318" r="9" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
        <rect x="294" y="140" width="52" height="66" rx="24" fill="#1E2A5A" />
        <rect x="284" y="192" width="72" height="64" rx="26" fill="#FFFFFF" />
        <path d="M308,192 L320,208 L332,192Z" fill="#1A4EBA" />
        <rect x="313" y="176" width="14" height="18" rx="5" fill="#F2C3A0" />
        <circle cx="320" cy="160" r="21" fill="#F6CFB2" />
        <path d="M298,160 Q299,134 322,134 Q345,136 343,158 Q331,146 314,150 Q304,153 298,160Z" fill="#1E2A5A" />
        <circle cx="313" cy="164" r="2" fill="#1E2A5A" />
        <circle cx="328" cy="164" r="2" fill="#1E2A5A" />
        <path d="M314,172 Q320,177 327,172" fill="none" stroke="#1E2A5A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M232,212 L272,212 L266,246 L226,246Z" fill="#CBD5E1" />
        <circle cx="249" cy="229" r="4" fill="#FFFFFF" />
        <rect x="140" y="246" width="324" height="14" rx="3" fill="#1A4EBA" />
        <path d="M150,260 L452,260 L452,400 L150,400Z" fill="#8DBAF9" />
        <path d="M150,346 L452,286 L452,318 L150,378Z" fill="#AECDFB" />
        <path d="M330,346 L408,331" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M350,360 L398,351" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="388" y="226" width="26" height="20" rx="4" fill="#F6B93B" />
        <path d="M401,226 L401,196 M401,214 L391,204 M401,206 L411,196" fill="none" stroke="#1E2A5A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="390" cy="203" r="6" fill="#1A4EBA" />
        <circle cx="412" cy="195" r="6" fill="#1A4EBA" />
        <circle cx="401" cy="188" r="6" fill="#1A4EBA" />
        <rect x="97" y="296" width="15" height="100" rx="6" fill="#1E2A5A" />
        <rect x="117" y="296" width="15" height="100" rx="6" fill="#1E2A5A" />
        <ellipse cx="102" cy="398" rx="12" ry="5" fill="#111A3D" />
        <ellipse cx="128" cy="398" rx="12" ry="5" fill="#111A3D" />
        <path d="M95,222 L82,284" fill="none" stroke="#F6B93B" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M60,290 L104,290 L101,328 L63,328Z" fill="#F3A3A3" />
        <path d="M72,290 Q82,274 92,290" fill="none" stroke="#1E2A5A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="82" cy="289" r="7" fill="#F6CFB2" />
        <rect x="86" y="200" width="56" height="104" rx="22" fill="#F6B93B" />
        <path d="M132,218 L178,250" fill="none" stroke="#F6B93B" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="183" cy="253" r="7" fill="#F6CFB2" />
        <rect x="108" y="186" width="14" height="18" rx="5" fill="#F2C3A0" />
        <circle cx="116" cy="174" r="20" fill="#F6CFB2" />
        <path d="M96,172 Q95,148 118,148 Q139,149 137,168 Q126,160 110,163 Q101,165 96,172Z" fill="#1E2A5A" />
        <circle cx="124" cy="177" r="2" fill="#1E2A5A" />
        <path d="M120,186 Q125,189 130,186" fill="none" stroke="#1E2A5A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M505,372 C468,330 468,252 505,198 C542,252 542,330 505,372Z" fill="#1A4EBA" />
        <path d="M505,370 L505,214 M505,262 L489,246 M505,292 L522,274 M505,322 L488,304" fill="none" stroke="#0E45B7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M486,368 L524,368 L519,400 L491,400Z" fill="#F6B93B" />
        <path d="M40,402 L560,402" fill="none" stroke="#1E2A5A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M90,414 L200,414 M240,414 L300,414 M420,414 L520,414" fill="none" stroke="#9DBEF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  if (variant === 'manager') {
    return (
      <svg
        viewBox="0 0 600 450"
        role="img"
        aria-label="Minh họa quản lý xem biểu đồ vận hành tòa nhà"
        className="block h-full w-full"
      >
        <path
          d="M80,250 C60,150 180,90 300,110 C420,130 520,120 545,220 C570,320 480,400 300,395 C150,390 95,340 80,250Z"
          fill="#E6EEFC"
        />
        <circle cx="150" cy="110" r="10" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
        <circle cx="560" cy="300" r="9" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
        <rect x="332" y="110" width="166" height="12" rx="4" fill="#1A4EBA" />
        <rect x="340" y="120" width="150" height="282" fill="#5B9BFA" />
        <rect x="462" y="120" width="28" height="282" fill="#4A88EE" />
        {[138, 168, 198, 228, 258, 288, 318, 348].map((y, row) =>
          [356, 384, 412, 440].map((x, col) => {
            const warm =
              (row === 0 && col === 2) ||
              (row === 1 && col === 3) ||
              (row === 3 && col === 1) ||
              (row === 4 && col === 2) ||
              (row === 7 && col === 0)
            return (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width="16"
                height="16"
                rx="2"
                fill={warm ? '#FFE08A' : '#DCEAFE'}
              />
            )
          }),
        )}
        <rect x="394" y="356" width="40" height="46" rx="3" fill="#1E2A5A" />
        <circle cx="486" cy="104" r="15" fill="#3CC48F" />
        <path d="M479.7,104 L484.8,109.4 L492.9,98.9" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="310" y="366" width="4" height="36" fill="#1E2A5A" />
        <circle cx="312" cy="362" r="16" fill="#0E45B7" />
        <rect x="528" y="366" width="4" height="36" fill="#1E2A5A" />
        <circle cx="530" cy="362" r="18" fill="#1A4EBA" />
        <rect x="242" y="118" width="124" height="86" rx="10" fill="#D3E1FB" />
        <rect x="238" y="112" width="124" height="86" rx="10" fill="#FFFFFF" />
        <rect x="252" y="124" width="50" height="6" rx="3" fill="#1E2A5A" />
        <rect x="254" y="170" width="12" height="16" rx="2" fill="#AECDFB" />
        <rect x="272" y="160" width="12" height="26" rx="2" fill="#8DBAF9" />
        <rect x="290" y="150" width="12" height="36" rx="2" fill="#5B9BFA" />
        <rect x="308" y="140" width="12" height="46" rx="2" fill="#1A4EBA" />
        <path d="M330,170 L340,152 L350,158" fill="none" stroke="#3CC48F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M343,150 L350,150 L350,157" fill="none" stroke="#3CC48F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M226,232 L250,200" fill="none" stroke={accentStroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 5" />
        <rect x="183" y="300" width="15" height="98" rx="6" fill="#1E2A5A" />
        <rect x="203" y="300" width="15" height="98" rx="6" fill="#1E2A5A" />
        <ellipse cx="188" cy="400" rx="12" ry="5" fill="#111A3D" />
        <ellipse cx="214" cy="400" rx="12" ry="5" fill="#111A3D" />
        <rect x="174" y="198" width="54" height="110" rx="22" fill="#F6B93B" />
        <path d="M191,198 L201,214 L211,198Z" fill="#FFFFFF" />
        <rect x="194" y="182" width="14" height="18" rx="5" fill="#F2C3A0" />
        <circle cx="201" cy="170" r="20" fill="#F6CFB2" />
        <path d="M181,168 Q181,144 203,144 Q224,145 222,166 Q211,156 195,159 Q186,161 181,168Z" fill="#1E2A5A" />
        <circle cx="208" cy="173" r="2" fill="#1E2A5A" />
        <path d="M204,182 Q209,185 214,182" fill="none" stroke="#1E2A5A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M182,220 L196,256 M222,220 L234,252" fill="none" stroke="#F6B93B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="192" y="232" width="56" height="40" rx="5" fill="#1E2A5A" />
        <rect x="196" y="236" width="48" height="32" rx="2" fill="#FFFFFF" />
        <rect x="202" y="254" width="6" height="10" fill="#AECDFB" />
        <rect x="212" y="248" width="6" height="16" fill="#8DBAF9" />
        <rect x="222" y="244" width="6" height="20" fill="#5B9BFA" />
        <rect x="232" y="240" width="6" height="24" fill="#1A4EBA" />
        <circle cx="198" cy="262" r="6" fill="#F6CFB2" />
        <circle cx="236" cy="258" r="6" fill="#F6CFB2" />
        <path d="M40,402 L560,402" fill="none" stroke="#1E2A5A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M90,414 L200,414 M240,414 L300,414 M420,414 L520,414" fill="none" stroke="#9DBEF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 600 450"
      role="img"
      aria-label="Minh họa tòa chung cư và các thẻ thu phí"
      className="block h-full w-full"
    >
      <path
        d="M80,250 C60,150 180,90 300,110 C420,130 520,120 545,220 C570,320 480,400 300,395 C150,390 95,340 80,250Z"
        fill="#E6EEFC"
      />
      <circle cx="560" cy="300" r="9" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
      <circle cx="170" cy="90" r="10" fill="none" stroke={accentStroke} strokeWidth="2" strokeDasharray="3 4" />
      <rect x="364" y="187" width="122" height="10" rx="4" fill="#7FB2F8" />
      <rect x="370" y="195" width="110" height="207" fill="#9CC3FB" />
      {[212, 240, 268, 296, 324, 352, 380].map((y, r) =>
        [386, 412, 438].map((x, c) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width="16"
            height="14"
            rx="2"
            fill={(r === 1 && c === 1) || (r === 3 && c === 1) ? '#FFE08A' : '#EEF4FF'}
          />
        )),
      )}
      <rect x="195" y="95" width="185" height="14" rx="4" fill="#1A4EBA" />
      <rect x="205" y="105" width="165" height="297" fill="#5B9BFA" />
      <rect x="340" y="105" width="30" height="297" fill="#4A88EE" />
      {[125, 155, 185, 215, 245, 275, 305].map((y, r) =>
        [222, 252, 282, 312].map((x, c) => {
          const warm =
            (r === 0 && c === 3) ||
            (r === 2 && c === 1) ||
            (r === 3 && c === 2) ||
            (r === 5 && c === 2) ||
            (r === 6 && c === 1)
          return (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="18"
              height="16"
              rx="2"
              fill={warm ? '#FFE08A' : '#DCEAFE'}
            />
          )
        }),
      )}
      <rect x="258" y="344" width="60" height="8" rx="3" fill="#F6B93B" />
      <rect x="268" y="352" width="40" height="50" rx="3" fill="#1E2A5A" />
      <rect x="170" y="366" width="4" height="36" fill="#1E2A5A" />
      <circle cx="172" cy="362" r="17" fill="#1A4EBA" />
      <rect x="518" y="366" width="4" height="36" fill="#1E2A5A" />
      <circle cx="520" cy="362" r="19" fill="#0E45B7" />
      <rect x="543" y="366" width="4" height="36" fill="#1E2A5A" />
      <circle cx="545" cy="362" r="12" fill="#1A4EBA" />
      <path d="M220,178 L246,178 M182,330 L214,330 M420,150 L392,170" fill="none" stroke={accentStroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 5" />
      <rect x="74" y="146" width="150" height="76" rx="10" fill="#D3E1FB" />
      <rect x="70" y="140" width="150" height="76" rx="10" fill="#FFFFFF" />
      <circle cx="96" cy="166" r="11" fill="#3CC48F" />
      <path d="M91.38,166 L95.12,169.96 L101.06,162.26" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="116" y="158" width="80" height="7" rx="3.5" fill={cardTextFill} />
      <rect x="116" y="172" width="56" height="6" rx="3" fill="#CBD5E1" />
      <rect x="84" y="194" width="122" height="10" rx="5" fill="#E6EEFC" />
      <rect x="84" y="194" width="92" height="10" rx="5" fill="#1A4EBA" />
      <rect x="424" y="90" width="150" height="90" rx="10" fill="#D3E1FB" />
      <rect x="420" y="84" width="150" height="90" rx="10" fill="#FFFFFF" />
      <rect x="434" y="98" width="60" height="6" rx="3" fill={cardTextFill} />
      <rect x="534" y="96" width="24" height="10" rx="5" fill="#DCFCE7" />
      <path d="M434,160 L458,148 L480,154 L504,134 L528,140 L554,118 L554,164 L434,164Z" fill="#E6EEFC" />
      <path d="M434,160 L458,148 L480,154 L504,134 L528,140 L554,118" fill="none" stroke={accentStroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="554" cy="118" r="4" fill="#1A4EBA" />
      <rect x="60" y="304" width="128" height="64" rx="10" fill="#D3E1FB" />
      <rect x="56" y="298" width="128" height="64" rx="10" fill="#FFFFFF" />
      <circle cx="84" cy="330" r="10" fill="none" stroke="#F6B93B" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="93" y="327" width="30" height="6" rx="2" fill="#F6B93B" />
      <rect x="112" y="333" width="5" height="9" rx="1" fill="#F6B93B" />
      <rect x="119" y="333" width="4" height="6" rx="1" fill="#F6B93B" />
      <rect x="134" y="316" width="38" height="6" rx="3" fill={cardTextFill} />
      <rect x="134" y="328" width="26" height="6" rx="3" fill="#CBD5E1" />
      <circle cx="166" cy="348" r="8" fill="#3CC48F" />
      <path d="M162.64,348 L165.36,350.88 L169.68,345.28" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M40,402 L560,402" fill="none" stroke="#1E2A5A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M90,414 L200,414 M240,414 L300,414 M420,414 L520,414" fill="none" stroke="#9DBEF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
