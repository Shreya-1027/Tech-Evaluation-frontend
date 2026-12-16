import React from 'react';
import { getClientColor } from '../utils/clientColors';

interface ClientNameProps {
  name: string | null | undefined;
  showName?: boolean;
}

export const ClientName: React.FC<ClientNameProps> = ({ name, showName = true }) => {
  if (!name) return null;

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: showName ? 6 : 0 }}>
      <span
        aria-hidden="true"
        style={{
          width: 11,
          height: 11,
          borderRadius: '50%',
          backgroundColor: getClientColor(name),
          flexShrink: 0,
        }}
      />
      {showName && <span>{name}</span>}
    </span>
  );
};
