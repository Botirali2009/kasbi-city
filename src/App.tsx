/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect } from 'react';
import SchoolWalkthrough from './components/SchoolWalkthrough';

// Story mode is not linked from anywhere on the public site; it only opens on its own hash
// and lives in a separate chunk, so normal visitors never download it.
const StoryMode = lazy(() => import('./story/StoryMode'));
const STORY_HASH = '#/ichki';

export default function App() {
  useEffect(() => {
    const onHash = () => window.location.reload();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  if (window.location.hash.startsWith(STORY_HASH)) {
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-black" />}>
        <StoryMode />
      </Suspense>
    );
  }
  return <SchoolWalkthrough />;
}
