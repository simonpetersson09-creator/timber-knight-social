import { useI18n } from "@/lib/i18n";
import { displayName, flagOf } from "@/lib/profile";

export function LeaderboardName({ player, me, name, country, playerNumber }: {
  player: string; me: string | undefined; name: string | null; country: string | null; playerNumber: number;
}) {
  const { t, lang } = useI18n();
  return (
    <div className="flex min-w-0 items-baseline">
      <span className="truncate">{country && `${flagOf(country)} `}{displayName({ name, player_number: playerNumber })}</span>
      {me !== undefined && player === me && <span className="shrink-0 whitespace-pre">{` (${t("you").toLocaleLowerCase(lang)})`}</span>}
    </div>
  );
}