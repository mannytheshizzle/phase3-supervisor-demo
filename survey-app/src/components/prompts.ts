export const questions = {
  preferred: 'Arrange all five objects as you would prefer them for this activity.',
  whole: (activity: string) => `Imagine the robot arranged the room like this. How acceptable would the entire arrangement be for ${activity}?`,
  privateRating: 'Would you accept the entire room arranged like this for the shared task? Rate each arrangement for yourself before discussion.',
  privateChoice: 'Which of these arrangements would you prefer for this shared task? Select None if you would choose none of them.',
  joint: 'Discuss the alternatives. Which arrangement would you want the robot to use for this shared task?',
  endorsement: 'Would you accept the arrangement you agreed on? Rate it privately for yourself.',
  evaluation: 'Would you accept this arrangement for the shared task? Rate each proposal independently.',
}
