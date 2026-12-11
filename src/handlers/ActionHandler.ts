import {chat_v1 as chatV1} from '@googleapis/chat';
import BaseHandler from './BaseHandler';
import NewPollFormCard from '../cards/NewPollFormCard';
import {
  addOptionToState,
  getConfigFromInput,
  getStateFromCard,
  getStateFromMessageId,
  isPollClosed,
  validateNewOption,
} from '../helpers/state';
import {callMessageApi} from '../helpers/api';
import {createDialogActionResponse, createStatusActionResponse} from '../helpers/response';
import PollCard from '../cards/PollCard';
import {ClosableType, MessageDialogConfig, PollFormInputs, PollState, Voter} from '../helpers/interfaces';
import AddOptionFormCard from '../cards/AddOptionFormCard';
import {saveVotes} from '../helpers/vote';
import {PROHIBITED_ICON_URL} from '../config/default';
import ClosePollFormCard from '../cards/ClosePollFormCard';
import MessageDialogCard from '../cards/MessageDialogCard';
import {createAutoCloseTask} from '../helpers/task';
import ScheduleClosePollFormCard from '../cards/ScheduleClosePollFormCard';
import PollDialogCard from '../cards/PollDialogCard';

/*
This list methods are used in the poll chat message
 */
interface PollAction {
  saveOption(): Promise<chatV1.Schema$Message>;

  getEventPollState(): PollState;
}

export default class ActionHandler extends BaseHandler implements PollAction {
  async process(): Promise<chatV1.Schema$Message> {
    const action = this.event.common?.invokedFunction;
    switch (action) {
      case 'start_poll':
        return await this.startPoll();
      case 'vote':
        return this.recordVote();
      case 'switch_vote':
        return this.switchVote();
      case 'vote_form':
        return this.voteForm();
      case 'add_option_form':
        return this.addOptionForm();
      case 'add_option':
        return await this.saveOption();
      case 'show_form':
        const pollForm = new NewPollFormCard({topic: '', choices: []}, this.getUserTimezone()).create();
        return createDialogActionResponse(pollForm);
      case 'new_poll_on_change':
        return this.newPollOnChange();
      case 'close_poll_form':
        return this.closePollForm();
      case 'close_poll':
        return await this.closePoll();
      case 'schedule_close_poll_form':
        return this.scheduleClosePollForm();
      case 'schedule_close_poll':
        return this.scheduleClosePoll();
      default:
        return createStatusActionResponse('Unknown action!', 'UNKNOWN');
    }
  }

  /**
   * Handle the custom start_poll action.
   *
   * @returns {object} Response to send back to Chat
   */
  async startPoll(): Promise<chatV1.Schema$Message> {
    // Get the form values
    const formValues: PollFormInputs = this.event.common!.formInputs! as PollFormInputs;
    const config = getConfigFromInput(formValues);

    if (!config.topic || config.choices.length === 0) {
      // Incomplete form submitted, rerender
      const dialog = new NewPollFormCard(config, this.getUserTimezone()).create();
      return createDialogActionResponse(dialog);
    }

    if (config.closedTime) {
      // because previously in the form, we marked up the time with user timezone offset
      const utcClosedTime = config.closedTime - this.getUserTimezone().offset;
      if (utcClosedTime < Date.now() - 360000) {
        const dialog = new NewPollFormCard(config, this.getUserTimezone()).create();
        return createDialogActionResponse(dialog);
      }
      config.closedTime = utcClosedTime;
    }

    const pollCardMessage = new PollCard({author: this.event.user, ...config},
      this.getUserTimezone()).createMessage();
    const request = {
      parent: this.event.space?.name,
      requestBody: pollCardMessage,
    };

    const apiResponse = await callMessageApi('create', request);
    if (apiResponse.status === 200 && apiResponse.data?.name) {
      await createAutoCloseTask(config, apiResponse.data.name);
      return createStatusActionResponse('Poll started.', 'OK');
    } else if (apiResponse.status === 444) {
      return {
        actionResponse: {
          type: 'NEW_MESSAGE',
        },
        ...pollCardMessage,
      };
    } else {
      return createStatusActionResponse('Failed to start poll.', 'UNKNOWN');
    }
  }

  /**
   * Handle the custom vote action. Updates the state to record
   * the user's vote then rerenders the card.
   *
   * @returns {object} Response to send back to Chat
   */
  recordVote() {
    const parameters = this.event.common?.parameters;
    if (!(parameters?.['index'])) {
      throw new Error('Index Out of Bounds');
    }
    const choice = parseInt(parameters['index']);
    const userId = this.event.user?.name ?? '';
    const userName = this.event.user?.displayName ?? '';
    const voter: Voter = {uid: userId, name: userName};
    const state = this.getEventPollState();
    if (!isValidChoice(choice, state)) {
      throw new Error('Index Out of Bounds');
    }

    // Add or update the user's selected option, unless the poll is closed.
    // A closed poll is just re-rendered so the user sees its final state.
    if (!isPollClosed(state)) {
      state.votes = saveVotes(choice, voter, state);
    }
    const card = new PollCard(state, this.getUserTimezone());
    return {
      thread: this.event.message?.thread,
      actionResponse: {
        type: 'UPDATE_MESSAGE',
      },
      cardsV2: [card.createCardWithId()],
    };
  }

  /**
   * Handle the custom vote action from poll dialog. Updates the state to record
   * the UI will be showed as a dialog
   * @param {boolean} eventPollState If true, the event state is from current event instead of calling API to get it
   * @returns {object} Response to send back to Chat
   */
  async switchVote(eventPollState: boolean=false) {
    const parameters = this.event.common?.parameters;
    if (!(parameters?.['index'])) {
      throw new Error('Index Out of Bounds');
    }
    const choice = parseInt(parameters['index']);
    const userId = this.event.user?.name ?? '';
    const userName = this.event.user?.displayName ?? '';
    const voter: Voter = {uid: userId, name: userName};
    let state;
    if (!eventPollState && this.event!.message!.name) {
      state = await getStateFromMessageId(this.event!.message!.name);
    } else {
      state = this.getEventPollState();
    }
    if (!isValidChoice(choice, state)) {
      throw new Error('Index Out of Bounds');
    }
    if (isPollClosed(state)) {
      return createStatusActionResponse('This poll is already closed', 'FAILED_PRECONDITION');
    }

    // Add or update the user's selected option
    state.votes = saveVotes(choice, voter, state);
    const cardMessage = new PollCard(state, this.getUserTimezone()).createMessage();
    const request = {
      name: this.event!.message!.name,
      requestBody: cardMessage,
      updateMask: 'cardsV2',
    };
    await callMessageApi('update', request);

    const card = new PollDialogCard(state, this.getUserTimezone(), voter);
    return createDialogActionResponse(card.create());
  }

  /**
   * Opens and starts a dialog that allows users to add details about a contact.
   *
   * @returns {object} open a dialog.
   */
  addOptionForm() {
    const state = this.getEventPollState();
    const dialog = new AddOptionFormCard(state).create();
    return createDialogActionResponse(dialog);
  };

  /**
   * Handle add new option input to the poll state
   * the user's vote then rerenders the card.
   *
   * @returns {object} Response to send back to Chat
   */
  async saveOption(): Promise<chatV1.Schema$Message> {
    const userName = this.event.user?.displayName ?? '';
    const state = this.getEventPollState();
    const formValues = this.event.common?.formInputs;
    const optionValue = formValues?.['value']?.stringInputs?.value?.[0]?.trim() ?? '';
    const validationError = validateNewOption(optionValue, state);
    if (validationError) {
      return createStatusActionResponse(validationError, 'INVALID_ARGUMENT');
    }
    addOptionToState(optionValue, state, userName);

    const cardMessage = new PollCard(state, this.getUserTimezone()).createMessage();

    const request = {
      name: this.event.message!.name,
      requestBody: cardMessage,
      updateMask: 'cardsV2',
    };
    const apiResponse = await callMessageApi('update', request);
    if (apiResponse.status === 200) {
      return createStatusActionResponse('Option is added', 'OK');
    } else if (apiResponse.status === 444) {
      return {
        thread: this.event.message?.thread,
        actionResponse: {
          type: 'UPDATE_MESSAGE',
        },
        ...cardMessage,
      };
    } else {
      return createStatusActionResponse('Failed to add option.', 'UNKNOWN');
    }
  }

  getEventPollState(): PollState {
    const stateJson = getStateFromCard(this.event);
    if (!stateJson) {
      throw new Error('no valid state in the event');
    }
    return JSON.parse(stateJson);
  }

  async closePoll(): Promise<chatV1.Schema$Message> {
    const state = this.getEventPollState();
    state.closedTime = Date.now();
    state.closedBy = this.event.user?.displayName ?? '';
    const cardMessage = new PollCard(state, this.getUserTimezone()).createMessage();
    const request = {
      name: this.event.message!.name,
      requestBody: cardMessage,
      updateMask: 'cardsV2',
    };

    if (!this.canClose(state)) {
      return createStatusActionResponse('This poll can not be closed by you', 'PERMISSION_DENIED');
    }

    const apiResponse = await callMessageApi('update', request);
    if (apiResponse.status === 200) {
      return createStatusActionResponse('Poll is closed', 'OK');
    } else if (apiResponse.status === 444) {
      return {
        thread: this.event.message?.thread,
        actionResponse: {
          type: 'UPDATE_MESSAGE',
        },
        ...cardMessage,
      };
    } else {
      return createStatusActionResponse('Failed to close poll.', 'UNKNOWN');
    }
  }

  closePollForm() {
    const state = this.getEventPollState();
    if (this.canClose(state)) {
      return createDialogActionResponse(new ClosePollFormCard(state, this.getUserTimezone()).create());
    }

    const dialogConfig: MessageDialogConfig = {
      title: 'Sorry, you can not close this poll',
      message: `The poll setting restricts the ability to close the poll to only the creator(${state.author?.displayName ?? 'unknown'}).`,
      imageUrl: PROHIBITED_ICON_URL,
    };
    return createDialogActionResponse(new MessageDialogCard(dialogConfig).create());
  }

  /**
   * Whether the current user may close (or schedule closing) this poll.
   *
   * @param {PollState} state - the poll state
   * @returns {boolean} true if the user is allowed
   */
  canClose(state: PollState): boolean {
    return state.type === ClosableType.CLOSEABLE_BY_ANYONE || state.author?.name === this.event.user?.name;
  }

  async scheduleClosePoll(): Promise<chatV1.Schema$Message> {
    const currentState = this.getEventPollState();
    if (!this.canClose(currentState)) {
      return createStatusActionResponse('This poll can not be closed by you', 'PERMISSION_DENIED');
    }
    const formValues: PollFormInputs = this.event.common!.formInputs! as PollFormInputs;
    const config = getConfigFromInput(formValues);

    // because previously in the form, we marked up the time with user timezone offset
    const utcClosedTime = config.closedTime! - this.getUserTimezone()?.offset;
    if (utcClosedTime < Date.now() - 360000) {
      const dialog = new ScheduleClosePollFormCard(config, this.getUserTimezone()).create();
      return createDialogActionResponse(dialog);
    }
    config.closedTime = utcClosedTime;
    config.autoClose = true;

    const state = currentState;
    state.closedTime = utcClosedTime;
    const cardMessage = new PollCard(state, this.getUserTimezone()).createMessage();

    const request = {
      name: this.event.message!.name,
      requestBody: cardMessage,
      updateMask: 'cardsV2',
    };
    // Save the new schedule in the message before creating the tasks: a task that is
    // already due could otherwise run first, read the old closedTime and be skipped as stale.
    const apiResponse = await callMessageApi('update', request);
    if (apiResponse.status === 444) {
      return createStatusActionResponse('Your admin need allow you using 3rd party application', 'UNKNOWN');
    } else if (apiResponse.status !== 200) {
      return createStatusActionResponse('Failed to schedule close poll. Unknown reason', 'UNKNOWN');
    }

    try {
      await createAutoCloseTask(config, this.event.message!.name!);
    } catch (error) {
      console.error('Failed to create auto close task', error);
      return createStatusActionResponse('Failed to schedule close poll. Unknown reason', 'UNKNOWN');
    }
    return createStatusActionResponse('Poll is scheduled to close', 'OK');
  }

  scheduleClosePollForm() {
    const state = this.getEventPollState();
    if (!this.canClose(state)) {
      return createStatusActionResponse('This poll can not be closed by you', 'PERMISSION_DENIED');
    }
    return createDialogActionResponse(new ScheduleClosePollFormCard(state, this.getUserTimezone()).create());
  }

  async voteForm() {
    return await this.switchVote(true);
  }

  newPollOnChange() {
    const formValues: PollFormInputs = this.event.common!.formInputs! as PollFormInputs;
    const config = getConfigFromInput(formValues);
    return createDialogActionResponse(new NewPollFormCard(config, this.getUserTimezone()).create());
  }
}

/**
 * Whether the choice index from a button click points at an existing option.
 *
 * @param {number} choice - parsed choice index
 * @param {PollState} state - the poll state
 * @returns {boolean} true when the index is valid
 */
function isValidChoice(choice: number, state: PollState): boolean {
  return Number.isInteger(choice) && choice >= 0 && choice < state.choices.length;
}
