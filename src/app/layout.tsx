import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../style.css';

export const metadata: Metadata = {
  title: 'Phố Flow — Thành phố trong tay bạn',
  description: 'Phố Flow — xây thành phố, kết nối đường phố và quan sát giao thông 3D.',
};
export const viewport: Viewport = { themeColor: '#f7f8f5' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="vi"><body>{children}</body></html>;
}
