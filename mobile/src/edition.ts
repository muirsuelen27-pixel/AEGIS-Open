// Only internal preview builds opt into the offline training environment.
export const trainingEnabled = process.env.EXPO_PUBLIC_ENABLE_TRAINING === 'true';
