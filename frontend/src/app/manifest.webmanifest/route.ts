import type { MetadataRoute } from 'next';
import { NextResponse } from 'next/server';
import { getInstitution } from '@/platform/tenancy/server';

/** Installed, the app carries the name, colours and emblem of the school it was opened at. */
export async function GET() {
  const { name, shortName, theme, emblem, defaultLanguage } = await getInstitution();
  const manifest: MetadataRoute.Manifest = {
    id: '/',
    name: name[defaultLanguage],
    short_name: shortName[defaultLanguage],
    lang: defaultLanguage,
    // The start page chooses the language and the workspace, or asks somebody to sign in.
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f4f7fc',
    theme_color: theme.signature,
    icons: [
      {
        src: emblem.icon,
        sizes: 'any',
        type: emblem.icon.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
      },
    ],
  };
  return NextResponse.json(manifest, {
    headers: {
      'Content-Type': 'application/manifest+json',
      // It names one school, and the address is the same for every school.
      'Cache-Control': 'private, no-cache',
    },
  });
}
