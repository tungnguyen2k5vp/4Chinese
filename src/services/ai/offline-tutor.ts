import { confusablePairs } from '@/data/confusable-words';
import { grammarSeed } from '@/db/grammar';
import { grammarGuides, normalizeGrammarSearch } from '@/services/learning/grammar-guides';
import { practiceScenes } from '@/services/learning/interactive-content';

export type TutorNote = { title: string; detail: string; example?: string; translation?: string };
export function findTutorNote(input: string): TutorNote | null {
  const query = normalizeGrammarSearch(input.trim()).slice(0, 200);
  if (!query) return null;
  const terms: string[] = query.match(/\p{Script=Han}+/gu) ?? [];
  const pair = confusablePairs.find(item => item.words.length > 1 && item.words.every(w => terms.includes(w.hanzi)));
  if (pair) return { title: pair.title, detail: pair.words.map(w => w.hanzi + ' · ' + w.pinyin + '\n' + w.usage).join('\n\n'),
    example: pair.examples?.[0]?.hanzi, translation: pair.examples?.[0]?.vi };
  const word = practiceScenes.flatMap(scene => scene.words).find(w => terms.includes(w.hanzi) || query === normalizeGrammarSearch(w.meaning) || query === normalizeGrammarSearch(w.pinyin));
  if (word) return { title: word.hanzi + ' · ' + word.pinyin, detail: word.meaning, example: word.sentence, translation: word.sentencePinyin + '\n' + word.translation };
  const grammar = grammarSeed.find(point => normalizeGrammarSearch(point.title) === query ||
    (terms.length === 1 && point.title.match(/\p{Script=Han}+/gu)?.includes(terms[0]!)));
  if (grammar) return { title: grammar.title, detail: [grammar.pattern, grammar.explanation, grammarGuides[grammar.id]?.tip].filter(Boolean).join('\n'),
    example: grammar.examples[0]?.hanzi, translation: grammar.examples[0]?.vi };
  return null;
}
