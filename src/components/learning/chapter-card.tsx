import Image, { type StaticImageData } from "next/image";
import { Card } from "@/components/ui/card";

type ChapterCardProps = {
  title: string;
  illustration: StaticImageData;
};

export function ChapterCard({ title, illustration }: ChapterCardProps) {
  return (
    <Card as="article" className="chapter-card">
      <div className="chapter-art">
        <Image src={illustration} alt="" fill sizes="(min-width: 864px) 150px, (min-width: 640px) 30vw, 110px" />
      </div>
      <div className="chapter-copy">
        <h3>{title}</h3>
        <p>Title preview</p>
      </div>
    </Card>
  );
}
