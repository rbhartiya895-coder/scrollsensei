import Image, { type StaticImageData } from "next/image";

export function ChapterCard({ title, illustration, note }: { title: string; illustration: StaticImageData; note: string }) {
  return (
    <article className="chapter-card">
      <Image src={illustration} alt="" sizes="96px" />
      <div><h3 lang="en">{title}</h3><p>{note}</p></div>
    </article>
  );
}
