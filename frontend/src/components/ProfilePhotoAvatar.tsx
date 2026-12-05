import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { getUserProfileInitial, isValidProfileImageUrl } from "@/lib/profileImageUrl";

type ProfilePhotoAvatarProps = {
  imageUrl: string | null | undefined;
  displayName?: string | null;
  email?: string | null;
  /** Root wrapper — set size here (e.g. h-11 w-11) */
  className?: string;
  imgClassName?: string;
  fallbackClassName?: string;
  alt?: string;
};

/**
 * Renders a profile photo only when src is a valid URL; otherwise a circular initial fallback.
 * Uses onError so broken/expired remote URLs never leave a broken image visible.
 */
export function ProfilePhotoAvatar({
  imageUrl,
  displayName,
  email,
  className,
  imgClassName,
  fallbackClassName,
  alt = "",
}: ProfilePhotoAvatarProps) {
  const canTryImage = isValidProfileImageUrl(imageUrl);
  const [imageFailed, setImageFailed] = useState(false);
  const initial = getUserProfileInitial(displayName, email);

  useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  if (!canTryImage || imageFailed) {
    return (
      <div
        className={cn(
          "flex h-full w-full shrink-0 items-center justify-center rounded-full font-display font-bold text-primary-foreground",
          fallbackClassName,
          className,
        )}
        aria-hidden
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={String(imageUrl).trim()}
      alt={alt}
      className={cn("h-full w-full shrink-0 rounded-full object-cover", imgClassName, className)}
      onError={() => setImageFailed(true)}
    />
  );
}
