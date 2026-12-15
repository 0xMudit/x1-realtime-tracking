export default function Preview({empty=false}:{empty?:boolean}){
  return <div className="cv-preview" aria-hidden="true">
    <svg viewBox="0 0 600 520" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="roads" width="116" height="82" patternUnits="userSpaceOnUse" patternTransform="rotate(-26)">
          <path d="M0 0H116V82H0ZM0 31H116M44 0V82M83 31V82" fill="none" stroke="#27302f" strokeWidth="2"/>
        </pattern>
        <pattern id="blocks" width="96" height="58" patternUnits="userSpaceOnUse" patternTransform="rotate(23)">
          <path d="M0 0H96V58H0ZM37 0V58M37 35H96" fill="none" stroke="#27302f" strokeWidth="3"/>
        </pattern>
      </defs>
      <rect width="600" height="520" fill="#141b1c"/>
      <rect width="600" height="520" fill="url(#roads)"/>
      <path d="M0 240L180 160 315 245 660 119V550H0Z" fill="#151c1c"/>
      <path d="M0 240L180 160 315 245 660 119V550H0Z" fill="url(#blocks)"/>
      <path d="M-20 94Q103 12 180 94T390 94L650 -32M-30 390Q180 311 322 393T650 340M97 0L40 314 460 525M18 223L285 110 361 200 598 110M400 0L275 520" fill="none" stroke="#36423f" strokeWidth="5"/>
      <path d="M-50 250C120 236 166 359 309 284S497 188 662 240" stroke="#193848" fill="none" strokeWidth="38"/>
      {!empty&&<>
        <path d="M96 460L132 382 221 346 266 241Q281 209 320 223L375 244Q398 252 411 217L470 81" fill="none" stroke="#0c1616" strokeWidth="15"/>
        <path d="M96 460L132 382 221 346 266 241Q281 209 320 223L375 244Q398 252 411 217L470 81" fill="none" stroke="#43dc9c" strokeWidth="6" strokeLinecap="round"/>
        {[[404,230,"Lead","#6cf5b6"],[257,264,"You","#ffffff"],[142,378,"Sweeper","#ffc460"]].map(([x,y,name,color])=>
          <g key={name} transform={"translate("+x+" "+y+")"}>
            <circle r="28" fill={String(color)} opacity=".14"/><circle r="16" fill="#101514" stroke={String(color)} strokeWidth="2"/>
            <path d="M0 -10L8 8 0 4 -8 8Z" fill={String(color)} transform="rotate(24)"/>
            <rect x="-46" y="-66" rx="9" width="92" height="33" fill="#080e0d" stroke="#3a4944"/>
            <text textAnchor="middle" fill="white" fontSize="15" fontWeight="600" y="-44">{name}</text>
          </g>)}
        <circle cx="470" cy="81" r="11" fill="white"/><circle cx="470" cy="81" r="6"/>
      </>}
    </svg>
    <div>{empty?"Waiting for someone to share a location":"Example convoy · 3 vehicles"}</div>
  </div>;
}
