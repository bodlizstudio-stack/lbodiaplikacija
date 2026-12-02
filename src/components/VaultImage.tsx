import React, { useEffect, useState } from 'react';
import { resolveVaultMediaUrl } from '../services/videoVaultService';
import { Icon, cx } from '../ui';

/** Resolves `idb://` vault URIs to object URLs; shows a skeleton while loading. */
export function useVaultUrl(uri?: string): { url: string; loading: boolean } {
  const direct = uri && !uri.startsWith('idb://') ? uri : '';
  const [url, setUrl] = useState(direct);
  const [loading, setLoading] = useState(Boolean(uri && !direct));

  useEffect(() => {
    let active = true;
    if (!uri) {
      setUrl('');
      setLoading(false);
      return;
    }
    if (!uri.startsWith('idb://')) {
      setUrl(uri);
      setLoading(false);
      return;
    }
    setLoading(true);
    resolveVaultMediaUrl(uri)
      .then((u) => active && setUrl(u))
      .catch(() => active && setUrl(''))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [uri]);

  return { url, loading };
}

export function VaultImage({
  uri,
  alt,
  className,
  onClick,
}: {
  uri?: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}) {
  const { url, loading } = useVaultUrl(uri);
  if (loading) return <div className={cx('skeleton', className)} aria-hidden="true" />;
  if (!url) {
    return (
      <div className={cx('flex items-center justify-center bg-surface-2 text-fg-3', className)} role="img" aria-label={alt}>
        <Icon name="image" size={22} />
      </div>
    );
  }
  const img = <img src={url} alt={alt} loading="lazy" decoding="async" className={cx(className, 'bg-surface-2')} />;
  if (!onClick) return img;
  return (
    <button type="button" onClick={onClick} className="block w-full cursor-zoom-in" aria-label={alt}>
      {img}
    </button>
  );
}
