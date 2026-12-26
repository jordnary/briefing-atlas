export type GalleryImage = {
  src: string;
  alt: string;
  caption: string;
  captionHtml?: string;
};
export function galleryParts(
  html: string,
): Array<{ html: string } | { images: GalleryImage[] }>;
export type ArticleCover = Pick<GalleryImage, 'src' | 'alt'> & {
  contain?: boolean;
};
export function galleryCover(html?: string): ArticleCover | undefined;
