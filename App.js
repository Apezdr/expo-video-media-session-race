import { useRef, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { createVideoPlayer, VideoView } from 'expo-video';

const SOURCE = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
const ROUNDS = 20;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function App() {
  const [player, setPlayer] = useState(null);
  const [status, setStatus] = useState('Idle');
  const running = useRef(false);

  async function run() {
    if (running.current) {
      return;
    }
    running.current = true;

    for (let round = 1; round <= ROUNDS; round++) {
      // Milliseconds between player B asking for the notification and player A's release.
      const delay = (round - 1) % 10;

      // Player A: created before the app knows what to play.
      const a = createVideoPlayer(null);
      a.showNowPlayingNotification = true;
      await sleep(500);

      // Player B: the one that plays. It should have a media session and a notification.
      const b = createVideoPlayer(SOURCE);
      b.showNowPlayingNotification = true;
      b.play();
      setPlayer(b);

      if (delay > 0) {
        await sleep(delay);
      }
      a.release();

      setStatus(`Round ${round} of ${ROUNDS}: B plays, A was released ${delay} ms after B asked for the notification`);
      await sleep(2500);
      // check.sh looks for B's media session when it sees this line.
      console.log(`[race] round ${round} check (delay ${delay} ms)`);
      await sleep(2500);

      setPlayer(null);
      await sleep(100);
      b.release();
      setStatus(`Round ${round} of ${ROUNDS}: closed`);
      await sleep(1500);
    }

    console.log('[race] done');
    setStatus('Done');
    running.current = false;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.status}>{status}</Text>
      {player ? <VideoView player={player} style={styles.video} nativeControls={false} /> : <View style={styles.video} />}
      <Button title={`Run ${ROUNDS} rounds`} onPress={run} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: '#fff',
    flex: 1,
    gap: 16,
    justifyContent: 'center',
    padding: 24,
  },
  status: {
    fontSize: 16,
    textAlign: 'center',
  },
  video: {
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
    width: '100%',
  },
});
