import PollDialogCard from '../../src/cards/PollDialogCard';
import {PollState} from '../../src/helpers/interfaces';
import {dummyLocalTimezone} from '../dummy';

const state: PollState = {
  topic: 'Lunch?',
  choices: ['Pizza', 'Sushi', 'Salad'],
  votes: {
    '0': [{uid: 'users/1', name: 'One'}],
    '1': [{uid: 'users/1', name: 'One'}, {uid: 'users/2', name: 'Two'}],
  },
  voteLimit: 2,
};

function findChoiceSwitches(card: ReturnType<PollDialogCard['create']>) {
  return card.sections!.flatMap((s) => s.widgets ?? [])
    .map((w) => w.decoratedText?.switchControl)
    .filter((s) => s !== undefined);
}

describe('PollDialogCard', () => {
  it('marks the voter\'s choices and warns when the vote limit is reached', () => {
    const card = new PollDialogCard(state, dummyLocalTimezone, {uid: 'users/1', name: 'One'}).create();
    const switches = findChoiceSwitches(card);
    expect(switches.map((s) => s!.selected)).toEqual([true, true, false]);
    expect(switches[2]!.onChangeAction!.function).toBe('switch_vote');
    expect(switches[2]!.onChangeAction!.parameters).toEqual([{key: 'index', value: '2'}]);

    const info = card.sections!.flatMap((s) => s.widgets ?? [])
      .find((w) => w.decoratedText?.text?.startsWith('You have voted'));
    expect(info!.decoratedText!.text).toBe('You have voted: 2 out of 2 (remaining: 0)');
    expect(info!.decoratedText!.bottomLabel).toBe('Vote limit reached. Your vote will be overwritten.');
  });

  it('shows remaining votes for a new voter and handles a poll without votes', () => {
    const card = new PollDialogCard({...state, votes: {}, voteLimit: 0}, dummyLocalTimezone,
      {uid: 'users/3'}).create();
    expect(findChoiceSwitches(card).every((s) => !s!.selected)).toBe(true);
    const info = card.sections!.flatMap((s) => s.widgets ?? [])
      .find((w) => w.decoratedText?.text?.startsWith('You have voted'));
    expect(info!.decoratedText!.text).toBe('You have voted: 0 out of 3 (remaining: 3)');
    expect(info!.decoratedText!.bottomLabel).toBe('');
  });

  it('returns no user votes when the poll has no votes object', () => {
    const dialog = new PollDialogCard({...state, votes: undefined}, dummyLocalTimezone, {uid: 'users/1'});
    expect(dialog.getUserVotes()).toEqual([]);
  });
});
