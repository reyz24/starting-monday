import { createStage } from './view/app.ts';
import { runDraft } from './view/draft.ts';
import { loadFonts } from './view/fonts.ts';

const [stage] = await Promise.all([createStage(), loadFonts()]);
runDraft(stage);
