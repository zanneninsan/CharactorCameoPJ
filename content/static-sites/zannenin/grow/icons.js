const paths={
 cup:'<path d="M6 4H2v2q0 6 6 6m10-8h4v2q0 6-6 6M12 15v4m-4 2h8" stroke-width="2"/><path d="M6 3h12v5c0 10-12 10-12 0Z" fill="#ffda56"/><path d="M9 6v2" stroke="#fff9e9"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
 check:'<path d="m5 12 5 5 9-10" stroke-width="3"/>',
 heart:'<path d="M12 21C9 18 2 14 2 8.6c0-5 6.3-7.1 10-2.4 3.7-4.7 10-2.6 10 2.4C22 14 15 18 12 21Z" fill="#f47892"/><path d="M5 9q0-2 2-2" stroke="white"/>',
 drop:'<path d="M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13Z" fill="#5accfa"/><path d="M8 15q0 3 3 3" stroke="white"/>',
 leaf:'<path d="M12 21V11m0 4Q1 16 2 5q10-1 10 10Zm0-5q1-9 10-8 0 10-10 8Z" fill="#a4c851"/><path d="M4 21q7-5 16 0Z" fill="#bc7a47"/>',
 can:'<path d="M17 8c8-1 7 8 1 8M9 8c-1-8 10-8 9 0"/><path fill="#73beb1" d="M8 8h11l1 11H8v-3L2 9l2-2 4 4Z"/><path d="m1 10 4-5M9 11h9m-9 6h10"/>',
 glass:'<path d="M5 3h14l-2 18H7Z" fill="#e4f5fa"/><path fill="#70ceec" d="M6 9q3-2 6 0t6 0l-1 12H7Z"/><path d="m10 12 .5 5" stroke="white"/>',
 bowl:'<path d="M8 3Q6 5 8 7m5-4q-2 2 0 4m2 3 6-7"/><ellipse cx="12" cy="12" rx="10" ry="3" fill="#f4b844"/><path d="M8 21h8M2 12a10 8 0 0 0 20 0q-10 4-20 0Z" fill="#eb6851"/>',
 star:'<path fill="#ffce51" d="m12 1 2.6 8L22 12l-7.4 3L12 23l-2.6-8L2 12l7.4-3Z"/><path d="M19 3v4m-2-2h4M3 17v4m-2-2h4"/>',
 hand:'<path fill="#ffc698" d="m8 21-6-9q-.6-3 2-2l4 4V5q1-3 3 0v6-8q2-2 3 0v8-6q2-2 3 0v7-4q2-2 3 1v8l-3 4Z"/>',
 mute:'<path d="M3 9v6h4l5 4V5L7 9Zm13 1 5 5m-5 0 5-5"/>',
 audio:'<path d="M3 9v6h4l5 4V5L7 9Zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
 redo:'<path d="M3 4v6h6m-6 0a9 9 0 1 1 2 8"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 copy:'<rect x="8" y="8" width="12" height="14" rx="2"/><path d="M15 5V2H3v14h2"/>',
 save:'<path d="M12 2v14m-5-5 5 5 5-5M3 16v5h18v-5"/>',
 share:'<path d="M12 3v12m-5-7 5-5 5 5M6 11H3v10h18V11h-3"/>',
 x:'<path d="M3 3l13 18h5L8 3Zm0 18 7-8m4-4 6-6"/>'
}
export const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>'
