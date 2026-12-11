import {PollState, TaskEvent} from '../helpers/interfaces';
import {callMessageApi} from '../helpers/api';
import {getStateFromCardName} from '../helpers/state';
import PollCard from '../cards/PollCard';
import {REMIND_BEFORE_CLOSE_MS, TASK_EARLY_TOLERANCE_MS} from '../config/default';

export default class TaskHandler {
  event: TaskEvent;

  public constructor(event: TaskEvent) {
    this.event = event;
  }

  async process(): Promise<void> {
    this.event.state = await this.getStateFromMessageId();

    switch (this.event.action) {
      case 'close_poll':
        await this.handleClosePollAction();
        break;
      case 'remind_all':
        await this.handleRemindAllAction();
        break;
      default:
        console.log('Unknown task');
    }
  }

  private async handleClosePollAction(): Promise<void> {
    if (this.event.state!.closedBy) {
      console.log('The poll is already closed by', this.event.state!.closedBy);
      return;
    }

    const closedTime = this.event.state!.closedTime;
    if (closedTime && closedTime > Date.now() + TASK_EARLY_TOLERANCE_MS) {
      // The close was rescheduled to a later time; this task is stale.
      console.log('Skipping stale close task, poll is scheduled to close at', closedTime);
      return;
    }

    if (!closedTime || closedTime > Date.now()) {
      this.event.state!.closedTime = Date.now();
    }

    this.event.state!.closedBy = 'scheduled auto-close';
    const apiResponse = await this.updatePollMessage(this.event.state!);

    if (apiResponse?.status !== 200) {
      throw new Error('Error when closing message');
    }
  }

  private async handleRemindAllAction(): Promise<void> {
    const closedTime = this.event.state!.closedTime;
    if (this.event.state!.closedBy || !closedTime || closedTime <= Date.now()) {
      return;
    }
    if (closedTime - Date.now() > REMIND_BEFORE_CLOSE_MS + TASK_EARLY_TOLERANCE_MS) {
      // The close was rescheduled to a later time; this reminder is stale.
      console.log('Skipping stale remind task, poll is scheduled to close at', closedTime);
      return;
    }
    await this.remindAll();
  }

  async getStateFromMessageId(): Promise<PollState> {
    const request = {
      name: this.event.id,
    };
    const apiResponse = await callMessageApi('get', request);
    const currentState = getStateFromCardName(apiResponse.data.cardsV2?.[0].card ?? {});
    if (!currentState) {
      console.log(apiResponse ? JSON.stringify(apiResponse) : 'empty response:' + this.event.id);
      throw new Error('State not found');
    }
    this.event.space = apiResponse.data.space;
    this.event.thread = apiResponse.data.thread;
    return JSON.parse(currentState) as PollState;
  }

  async updatePollMessage(currentState: PollState) {
    const localeTimezone = {locale: 'en', offset: 0, id: 'UTC'};
    const cardMessage = new PollCard(currentState, localeTimezone).createMessage();
    const request = {
      name: this.event.id,
      requestBody: cardMessage,
      updateMask: 'cardsV2',
    };
    return await callMessageApi('update', request);
  }

  async remindAll() {
    const text = `<users/all>, The poll with the topic *${this.event.state!.topic}*  is reaching its finale. Please wrap up your voting now.`;

    const request = {
      name: this.event.id,
      parent: this.event.space!.name,
      messageReplyOption: 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD',
      requestBody: {
        text, thread: this.event.thread,
      },
    };
    return await callMessageApi('create', request);
  }
}
