import { BookOpen, Leaf, Sparkles, Target } from "lucide-react";
import type { Profile } from "@/lib/schemas/profile";

const icons = { reader: BookOpen, spark: Sparkles, focus: Target, leaf: Leaf };

export function PlayerAvatar({ avatar, size = 23 }: { avatar: NonNullable<Profile["avatar"]>; size?: number }) {
  const Icon = icons[avatar];
  return <Icon size={size} strokeWidth={2.4} aria-hidden="true" />;
}
