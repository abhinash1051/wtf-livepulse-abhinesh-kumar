import React from 'react';

const Skeleton = ({ className }) => (
  <div className={`animate-pulse bg-slate-800 rounded ${className}`}></div>
);

export default Skeleton;
