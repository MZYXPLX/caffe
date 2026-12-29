// A punch card (canvas 8b), opened from Wallet, Home, the café page and the welcome screen. The
// card is the brand's, so any of a chain's cafés opens it (D48).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { HOME_PATHS } from '../../../../components/home/links';
import { ShareOffers } from '../../../../components/friends/ShareOffer';
import { CardDetail } from '../../../../components/wallet/CardDetail';
import { NoCard } from '../../../../components/wallet/NoCard';
import { useBackTo } from '../../../../components/wallet/useBackTo';
import {
  dataNow,
  useCardCheckIn,
  usePunchShares,
  useShareOrders,
  useWalletCard,
} from '../../../../data';
import { useFirstVersion } from '../../../../lib/firstVersion';
import { sharePath } from '../../../../lib/friends';
import { redeemHref, withReadyRewards } from '../../../../lib/wallet';

export default function CardScreen() {
  const router = useRouter();
  /** `from`: opened from Home, where Back goes again. */
  const { cafe, from } = useLocalSearchParams<{ cafe: string; from?: string }>();
  const loaded = useWalletCard(cafe);
  const now = dataNow();
  // The first version has always had the code on the card as well.
  const firstVersion = useFirstVersion();
  const checkInAt = useCardCheckIn(firstVersion ? cafe : undefined);
  const brandId = loaded.status === 'ready' ? loaded.data?.brand.id : undefined;
  const orders = useShareOrders(true);
  const shares = usePunchShares(brandId);

  const back = useBackTo(from === '/home' ? from : null);

  if (loaded.status !== 'ready' || !loaded.data) return <NoCard loaded={loaded} onBack={back} />;
  const card = withReadyRewards(loaded.data, now);
  const nearest = card.brand.cafes[0]!;

  return (
    <CardDetail
      card={card}
      now={now}
      onBack={back}
      shares={shares}
      offer={
        <ShareOffers
          orders={orders.filter((order) => order.brandId === brandId)}
          now={now}
          onShare={(order) => router.push(sharePath(order.visitId) as Href)}
        />
      }
      checkIn={
        checkInAt
          ? {
              cafeName: checkInAt.shortName,
              onPress: () => router.push(HOME_PATHS.checkIn(checkInAt.id) as Href),
            }
          : undefined
      }
      onReward={(reward) => router.push(redeemHref(nearest.id, reward.id) as Href)}
    />
  );
}
