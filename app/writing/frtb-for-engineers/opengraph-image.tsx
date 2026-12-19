import { handWrittenArticle } from '@/app/lib/writing';
import { ARTICLE_CARD_SIZE, articleCard } from '../og-card';

const article = handWrittenArticle('frtb-for-engineers');

export const alt = article.title;
export const size = ARTICLE_CARD_SIZE;
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return articleCard(article);
}
