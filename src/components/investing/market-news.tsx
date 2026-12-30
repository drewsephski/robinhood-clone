import { useState } from 'react';
import { Pressable, StyleSheet, View, Text } from 'react-native';
import { StoryArt } from './discover-art';
import type { Story } from './discover-data';
import { type Asset, percent } from './market';
import { s, Sheet, green, orange } from './ui';

type Open = (asset: Asset) => void;

export function News({ stories, open }: { stories: Story[]; open: Open }) {
  const [article, setArticle] = useState<Story | null>(null);
  return (
    <View>
      <Text accessibilityRole="header" style={s.heading}>
        Market news
      </Text>
      {stories.map((story) => {
        const { ticker, change } = story.asset;
        return (
          <Pressable
            key={ticker}
            accessibilityRole="button"
            onPress={() => setArticle(story)}
            style={({ hovered, pressed }) => [
              s.item,
              styles.story,
              (hovered || pressed) && s.active,
            ]}
          >
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.note}>
                {story.source} · {story.time}
              </Text>
              <Text style={[s.text, s.bold]}>{story.headline}</Text>
              <Text style={styles.byline}>
                {ticker}{' '}
                <Text style={{ color: change >= 0 ? green : orange }}>{percent(change)}</Text>
              </Text>
            </View>
            <StoryArt ticker={ticker} />
          </Pressable>
        );
      })}
      <Text style={[s.note, { marginTop: 16 }]}>
        Simulated news and market data for paper trading.
      </Text>
      {article && (
        <NewsSheet
          story={article}
          asset={article.asset}
          close={() => setArticle(null)}
          open={open}
        />
      )}
    </View>
  );
}

export function NewsSheet({
  story,
  asset,
  close,
  open,
}: {
  story: Omit<Story, 'asset'>;
  asset: Asset;
  close: () => void;
  open?: Open;
}) {
  return (
    <Sheet title={story.source} close={close}>
      {(dismiss) => (
        <>
          <Text style={s.note}>
            {asset.ticker} · {story.time} ago · Simulated news
          </Text>
          <Text style={s.heading}>{story.headline}</Text>
          <Text style={[s.text, { lineHeight: 26 }]}>{story.body}</Text>
          {open && (
            <Pressable
              accessibilityRole="button"
              style={s.button}
              onPress={() =>
                dismiss(() => {
                  close();
                  open(asset);
                })
              }
            >
              <Text style={s.buttonLabel}>View {asset.ticker}</Text>
            </Pressable>
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  story: { gap: 14, alignItems: 'center' },
  byline: { fontSize: 13, fontWeight: '600' },
});
