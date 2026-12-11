// @ts-ignore: mock
import PollCard, {mockCreateCardWithId} from '../src/cards/PollCard';
// @ts-ignore: mock
import ClosePollFormCard, {mockCreateClosePollFormCard} from '../src/cards/ClosePollFormCard';
// @ts-ignore: mock
import ScheduleClosePollFormCard, {mockScheduleCreateClosePollFormCard} from '../src/cards/ScheduleClosePollFormCard';

import ActionHandler from '../src/handlers/ActionHandler';
import * as taskHelper from '../src/helpers/task';
// @ts-ignore: dummy test
import dummyAddOptionForm from './json/add_option_form.json';
import {mockCreate, mockGoogleAuth, mockUpdate} from './mocks';
import {createDialogActionResponse, createStatusActionResponse} from '../src/helpers/response';
import NewPollFormCard from '../src/cards/NewPollFormCard';
import {chat_v1 as chatV1} from '@googleapis/chat';
import {ClosableType, PollForm} from '../src/helpers/interfaces';
import {PROHIBITED_ICON_URL} from '../src/config/default';
import MessageDialogCard from '../src/cards/MessageDialogCard';
import {dummyLocalTimezone} from './dummy';
import {DEFAULT_LOCALE_TIMEZONE} from '../src/helpers/time';
import PollDialogCard, {mockCreatePollDialogCard} from '../src/cards/PollDialogCard';

jest.mock('../src/cards/PollCard');
jest.mock('../src/cards/PollDialogCard');
jest.mock('../src/cards/ClosePollFormCard');
jest.mock('../src/cards/ScheduleClosePollFormCard');

jest.mock('@googleapis/chat', () => {
  return {
    auth: {
      GoogleAuth: jest.fn(() => mockGoogleAuth),
    },
    chat: jest.fn().mockImplementation(() => {
      return {
        spaces: {
          messages: {
            create: mockCreate,
            update: mockUpdate,
          },
        },
      };
    }),
  };
});
jest.mock('@google-cloud/tasks', () => {
  return {
    CloudTasksClient: jest.fn(() => {
      return {
        createTask: jest.fn().mockResolvedValue([{name: 'testEmail'}]),
        queuePath: jest.fn().mockResolvedValue({
          email: 'testEmail',
        }),
      };
    }),
  };
});

it('should add a new option to the poll state and return an "OK" status message', async () => {
  // Mock event object
  const event = {
    user: {
      displayName: 'John Doe',
    },
    common: {
      formInputs: {
        value: {
          stringInputs: {
            value: ['Option 1'],
          },
        },
      },
    },
    message: {
      name: 'messageName',
    },
  };

  // Mock getEventPollState function
  const getEventPollStateMock = jest.fn()
    .mockImplementation(() => ({choices: [], choiceCreator: {}, optionable: true}));

  // Create instance of ActionHandler
  const actionHandler = new ActionHandler(event);

  // Mock getEventPollState method
  actionHandler.getEventPollState = getEventPollStateMock;

  // Call saveOption method
  const result = await actionHandler.saveOption();

  expect(getEventPollStateMock).toHaveBeenCalled();
  expect(mockUpdate).toHaveBeenCalledWith({name: 'messageName', requestBody: {cardsV2: []}, updateMask: 'cardsV2'});
  expect(result).toEqual(createStatusActionResponse('Option is added'));

  const actionHandler2 = new ActionHandler(event);

  actionHandler2.getEventPollState = getEventPollStateMock;
  mockUpdate.mockResolvedValue({status: 400});
  const result2 = await actionHandler2.saveOption();
  expect(result2).toEqual(createStatusActionResponse('Failed to add option.', 'UNKNOWN'));
});

describe('process', () => {
  it('should return a message with a poll card when the action is "start_poll"', async () => {
    // Mock the startPoll function
    const startPollMock = jest.fn().mockReturnValue({});

    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'start_poll'}});

    // Mock the startPoll function in the ActionHandler instance
    actionHandler.startPoll = startPollMock;

    // Call the process method
    await actionHandler.process();

    // Expect the startPoll  to be called
    expect(startPollMock).toHaveBeenCalled();
  });

  it('should return a message with an updated poll card when the action is "vote"', async () => {
    // Mock the recordVote function
    const recordVoteMock = jest.fn().mockReturnValue({});

    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'vote'}});

    // Mock the recordVote function in the ActionHandler instance
    actionHandler.recordVote = recordVoteMock;

    // Call the process method
    await actionHandler.process();

    // Expect the recordVote function to be called
    expect(recordVoteMock).toHaveBeenCalled();
  });

  it('should return a dialog with an add option form when the action is "add_option_form"', async () => {
    // Mock the addOptionForm function
    const addOptionFormMock = jest.fn().mockReturnValue({});

    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'add_option_form'}});

    // Mock the addOptionForm function in the ActionHandler instance
    actionHandler.addOptionForm = addOptionFormMock;

    // Call the process method
    await actionHandler.process();

    // Expect the addOptionForm function to be called
    expect(addOptionFormMock).toHaveBeenCalled();
  });
  it('should return a dialog with an add option form when the action is "add_option_form"', async () => {
    // Mock the addOptionForm function
    const addOptionFormMock = jest.fn().mockReturnValue({});

    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'add_option_form'}});

    // Mock the addOptionForm function in the ActionHandler instance
    actionHandler.addOptionForm = addOptionFormMock;

    // Call the process method
    await actionHandler.process();

    // Expect the addOptionForm function to be called
    expect(addOptionFormMock).toHaveBeenCalled();
  });

  it('should create a dialog with AddOptionFormCard and return it as an actionResponse', () => {
    // Arrange
    const card = {
      sections: [
        {
          widgets: [
            {
              decoratedText: {
                button: {
                  onClick: {
                    action: {
                      parameters: [
                        {
                          value: '{"topic":"Who is the most handsome AI?", "choices": []}',
                        },
                      ],
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    };
    const cardWithId: chatV1.Schema$CardWithId = {
      cardId: 'cardId',
      card,
    };
    const event = {
      message: {
        cardsV2: [cardWithId],
      },
    };
    const expectedDialog = {
      body: dummyAddOptionForm,
    };
    const actionHandler = new ActionHandler(event);
    actionHandler.getEventPollState = jest.fn().
      mockReturnValue({'topic': 'Who is the most handsome AI?', 'choices': []});
    // Act
    const result = actionHandler.addOptionForm();

    // Assert
    expect(result).toEqual({
      actionResponse: {
        type: 'DIALOG',
        dialogAction: {
          dialog: expectedDialog,
        },
      },
    });
  });

  // Tests that the 'add_option' action returns a message with an updated poll card
  it('should return a message with an updated poll card when the action is "add_option"', async () => {
    // Mock the saveOption function
    const saveOptionMock = jest.fn().mockReturnValue({});

    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'add_option'}});

    // Mock the saveOption function in the ActionHandler instance
    actionHandler.saveOption = saveOptionMock;

    // Call the process method
    await actionHandler.process();

    // Expect the saveOption function to be called
    expect(saveOptionMock).toHaveBeenCalled();
  });

  it('should return a message with an updated poll card when the action is "close_poll_form"', async () => {
    // Mock the closePollForm function
    const closePollFormMock = jest.fn().mockReturnValue({});

    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'close_poll_form'}});

    // Mock the closePollForm function in the ActionHandler instance
    actionHandler.closePollForm = closePollFormMock;

    // Call the process method
    await actionHandler.process();

    // Expect the saveOption function to be called
    expect(closePollFormMock).toHaveBeenCalled();
  });

  it('other actions"', async () => {
    const switchVoteMock = jest.fn().mockReturnValue({});
    const voteFormMock = jest.fn().mockReturnValue({});

    const actionHandler = new ActionHandler({common: {invokedFunction: 'switch_vote'}});
    actionHandler.switchVote = switchVoteMock;
    await actionHandler.process();

    const actionHandler2 = new ActionHandler({common: {invokedFunction: 'vote_form'}});
    actionHandler2.voteForm = voteFormMock;
    await actionHandler2.process();


    expect(switchVoteMock).toHaveBeenCalled();
    expect(voteFormMock).toHaveBeenCalled();
  });

  // Tests that the 'unknown' action returns a message with an updated poll card
  it('should return a message with an updated poll card when the action is "add_option"', async () => {
    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({common: {invokedFunction: 'unknown'}});

    // Call the process method
    const result = await actionHandler.process();

    // Expect the saveOption function to be called
    expect(result).toEqual(createStatusActionResponse('Unknown action!', 'UNKNOWN'));
  });

  it('should rebuild poll form with inputted data when new_poll_on_change invoked', async () => {
    const event = {
      common: {
        invokedFunction: 'new_poll_on_change',
        formInputs: {
          topic: {stringInputs: {value: ['Yay or Nay']}},
          allow_add_option: {stringInputs: {value: ['0']}},
          type: {stringInputs: {value: ['2']}},
          option0: {stringInputs: {value: ['Yay']}},
          option1: {stringInputs: {value: ['Nae']}},
        },
      },
      user: {displayName: 'User'},
      space: {name: 'Space'},
    };
    const actionHandler = new ActionHandler(event);
    const result = await actionHandler.process();
    const expectedConfig: PollForm = {topic: 'Yay or Nay', choices: ['Yay', 'Nae'], optionable: false, type: 2};
    const expectedCard = new NewPollFormCard(expectedConfig, dummyLocalTimezone).create();
    const expectedResponse = createDialogActionResponse(expectedCard);
    expect(result).toEqual(expectedResponse);
  });
});

describe('startPoll', () => {
  // Tests that a valid form is submitted and a poll card is created and displayed in the space
  it('should create and display poll card when valid form is submitted', async () => {
    const event = {
      common: {
        invokedFunction: 'start_poll',
        formInputs: {
          topic: {stringInputs: {value: ['Topic']}},
          allow_add_option: {stringInputs: {value: ['0']}},
          type: {stringInputs: {value: ['0']}},
          option0: {stringInputs: {value: ['Yay']}},
          option1: {stringInputs: {value: ['Nae']}},
          option2: {stringInputs: {value: ['']}},
          option3: {stringInputs: {value: ['']}},
          option4: {stringInputs: {value: ['']}},
          option5: {stringInputs: {value: ['No Way']}},
          is_autoclose: {stringInputs: {value: ['1']}},
          close_schedule_time: {dateTimeInput: {msSinceEpoch: Date.now().toString()}},
        },
        timeZone: {'id': 'America/New_York'},
      },
      user: {displayName: 'User'},
      space: {name: 'Space'},
    };

    const actionHandler = new ActionHandler(event);

    // will throw error because not all required environment variables are set
    await expect(async () => {
      await actionHandler.startPoll();
    }).rejects.toThrowError('Missing required environment variables');
    // duplicate test with another way for reference to test the error
    await actionHandler.startPoll().catch((error) => {
      expect(error).toEqual(new Error('Missing required environment variables'));
    });

    process.env.GCP_PROJECT = 'test-project';
    process.env.QUEUE_NAME = 'test-queue';
    process.env.FUNCTION_REGION = 'us-central1';
    const result = await actionHandler.startPoll();

    const pollCardMessage = new PollCard({
      topic: 'Topic',
      choiceCreator: undefined,
      author: event.user,
      choices: ['Yae', 'Nae', 'No Way'],
      votes: {'0': [], '1': []},
      anon: false,
      optionable: false,
    }, dummyLocalTimezone).createMessage();

    const request = {
      parent: event.space?.name,
      requestBody: pollCardMessage,
    };

    expect(result).toEqual(createStatusActionResponse('Poll started.', 'OK'));
    expect(mockCreate).toHaveBeenCalledWith(request);

    // when google API return invalid data, it should return an error message
    mockCreate.mockResolvedValue({status: 400, data: {}});
    const actionHandler2 = new ActionHandler(event);
    const result2 = await actionHandler2.startPoll();
    expect(result2).toEqual(createStatusActionResponse('Failed to start poll.', 'UNKNOWN'));
  });

  // Tests that an incomplete form is submitted and the form is rerendered
  it('should rerender form when incomplete form is submitted', async () => {
    // Mock event object
    const event = {
      common: {
        formInputs: {
          topic: {stringInputs: {value: ['']}},
          is_anonymous: {stringInputs: {value: ['1']}},
          allow_add_option: {stringInputs: {value: ['1']}},
          type: {stringInputs: {value: ['1']}},
          option0: {stringInputs: {value: ['Option 1']}},
        },
      },
    };

    const actionHandler = new ActionHandler(event);

    const result = await actionHandler.startPoll();

    expect(result).toEqual({
      actionResponse: {
        type: 'DIALOG',
        dialogAction: {
          dialog: {
            body: new NewPollFormCard({
              topic: '',
              choices: ['Option 1'],
              anon: true,
              type: 1,
            }, dummyLocalTimezone).create(),
          },
        },
      },
    });
  });

  // we should validate the input from the form
  it('should rerender form when the closed time less than now', async () => {
    // Mock event object
    const event = {
      common: {
        invokedFunction: 'start_poll',
        formInputs: {
          topic: {stringInputs: {value: ['Yay or Nae']}},
          allow_add_option: {stringInputs: {value: ['0']}},
          type: {stringInputs: {value: ['0']}},
          option0: {stringInputs: {value: ['Yay']}},
          option1: {stringInputs: {value: ['Nae']}},
          option2: {stringInputs: {value: ['']}},
          is_autoclose: {stringInputs: {value: ['1']}},
          close_schedule_time: {dateTimeInput: {msSinceEpoch: (Date.now() - 3600000).toString()}},
        },
        timeZone: {'id': 'Asia/Jakarta'},
      },
      user: {displayName: 'User'},
      space: {name: 'Space'},
    };

    const actionHandler = new ActionHandler(event);

    const result = await actionHandler.startPoll();
    expect(result.actionResponse.dialogAction.dialog.body).toBeDefined();
  });
});
describe('recordVote', () => {
  it('should throw an error if the index parameter is missing', () => {
    const event = {
      common: {
        parameters: {},
      },
    };
    const actionHandler = new ActionHandler(event);

    expect(() => actionHandler.recordVote()).toThrow('Index Out of Bounds');
    expect(() => actionHandler.getEventPollState()).toThrow('no valid card in the event');
    const event2 = {
      common: {
        parameters: {},
      },
      message: {
        thread: {
          'name': 'spaces/AAAAN0lf83o/threads/DJXfo5DXcTA',
        },
        cardsV2: [{cardId: 'card', card: {}}],
      },
    };
    const actionHandler2 = new ActionHandler(event2);
    expect(() => actionHandler2.getEventPollState()).toThrow('no valid state in the event');
  });
  it('should update an existing vote with a new vote', () => {
    const event = {
      common: {
        parameters: {
          index: '1',
          state: '{"choices": ["a", "b"], "votes": {"0": [{"uid": "userId", "name": "userName"}]}, "anon": false}',
        },
      },
      user: {
        name: 'userId2',
        displayName: 'userName2',
      },
      message: {
        thread: {
          'name': 'spaces/AAAAN0lf83o/threads/DJXfo5DXcTA',
        },
        cardsV2: [{cardId: 'card', card: {}}],
      },
    };
    const actionHandler = new ActionHandler(event);
    const response = actionHandler.recordVote();

    const expectedResponse = {
      thread: {
        'name': 'spaces/AAAAN0lf83o/threads/DJXfo5DXcTA',
      },
      actionResponse: {
        type: 'UPDATE_MESSAGE',
      },
      cardsV2: ['card'],
    };
    const expectedPollState = {
      choices: ['a', 'b'],
      votes: {
        '0': [{uid: 'userId', name: 'userName'}],
        '1': [{uid: 'userId2', name: 'userName2'}],
      }, anon: false,
    };
    expect(PollCard).toHaveBeenCalledWith(expectedPollState, DEFAULT_LOCALE_TIMEZONE);
    expect(mockCreateCardWithId).toHaveBeenCalled();
    expect(response).toEqual(expectedResponse);
    expect(actionHandler.getEventPollState()).toEqual({
      choices: ['a', 'b'],
      votes: {
        '0': [{uid: 'userId', name: 'userName'}],
      }, anon: false,
    });
  });
});

describe('closePoll', () => {
  it('should close the poll and return a status message with "Poll is closed" and status "OK"', async () => {
    const expectedResponse = {
      actionResponse: {
        type: 'DIALOG',
        dialogAction: {
          actionStatus: {
            statusCode: 'OK',
            userFacingMessage: 'Poll is closed',
          },
        },
      },
    };
    mockUpdate.mockResolvedValue({'status': 200, 'data': {}});

    const actionHandler = new ActionHandler({message: {name: 'messageName'}});
    actionHandler.getEventPollState = jest.fn().mockReturnValue({});
    const result = await actionHandler.closePoll();

    expect(result).toEqual(expectedResponse);
    expect(mockUpdate).toHaveBeenCalledWith({name: 'messageName', requestBody: {cardsV2: []}, updateMask: 'cardsV2'});
  });

  it('should return a status message with "Failed to close poll." when the call to "callMessageApi" fails',
    async () => {
      // Arrange
      const state = {
        closedTime: undefined,
      };
      const expectedResponse = {
        actionResponse: {
          type: 'DIALOG',
          dialogAction: {
            actionStatus: {
              statusCode: 'UNKNOWN',
              userFacingMessage: 'Failed to close poll.',
            },
          },
        },
      };

      mockUpdate.mockResolvedValue({'status': 400, 'data': {}});

      const actionHandler = new ActionHandler({message: {name: 'messageName'}});
      actionHandler.getEventPollState = jest.fn().mockReturnValue(state);

      const result = await actionHandler.closePoll();

      expect(result).toEqual(expectedResponse);
      expect(state.closedTime).toBeDefined();

      mockUpdate.mockResolvedValue(undefined);
      await actionHandler.closePoll().catch((error) => {
        expect(error).toEqual(new Error('Empty response'));
      });
    });
});

describe('closePollForm', () => {
  it('should allow the creator of the poll with CLOSEABLE_BY_CREATOR type to close the poll', () => {
    const state = {
      type: ClosableType.CLOSEABLE_BY_CREATOR,
      author: {name: 'creator'},
    };
    const event = {
      user: {name: 'creator'},
    };
    const actionHandler = new ActionHandler(event);
    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
    actionHandler.closePollForm();

    expect(ClosePollFormCard).toHaveBeenCalledWith(state, DEFAULT_LOCALE_TIMEZONE);
    expect(mockCreateClosePollFormCard).toHaveBeenCalled();
  });
  it('should disallow the creator of the poll with CLOSEABLE_BY_CREATOR type to close the poll', () => {
    const state = {
      type: ClosableType.CLOSEABLE_BY_CREATOR,
      author: {name: 'creator', displayName: 'creator user'},
    };
    const event = {
      user: {name: 'other user'},
    };
    const actionHandler = new ActionHandler(event);
    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);

    const dialogConfig = {
      title: 'Sorry, you can not close this poll',
      message: `The poll setting restricts the ability to close the poll to only the creator(${state.author!.displayName}).`,
      imageUrl: PROHIBITED_ICON_URL,
    };
    const expectedResponse = createDialogActionResponse(new MessageDialogCard(dialogConfig).create());
    const result = actionHandler.closePollForm();
    expect(result).toEqual(expectedResponse);
  });
});

describe('scheduleClosePoll', () => {
  it('should return a message with an updated poll card when the action is "close_poll_form"', async () => {
    // Mock the closePollForm function
    const state = {
      type: ClosableType.CLOSEABLE_BY_CREATOR,
      author: {name: 'creator', displayName: 'creator test user'},
    };
    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({
      common: {invokedFunction: 'schedule_close_poll_form'},
      user: {name: 'creator'},
    });

    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);

    // Call the process method
    await actionHandler.process();

    // Expect the saveOption function to be called
    expect(ScheduleClosePollFormCard).toHaveBeenCalled();
    expect(mockScheduleCreateClosePollFormCard).toHaveBeenCalled();
    expect(actionHandler.getEventPollState).toHaveBeenCalled();
  });

  it('should return schedule close form card when the schedule input time is in the past', async () => {
    // Create an instance of ActionHandler
    const actionHandler = new ActionHandler({
      common: {
        invokedFunction: 'schedule_close_poll',
        formInputs: {
          close_schedule_time: {dateTimeInput: {msSinceEpoch: (Date.now() - 1000000).toString()}},
        },
      },
      message: {'name': 'anu'},
    });
    actionHandler.getEventPollState = jest.fn().mockReturnValue({type: ClosableType.CLOSEABLE_BY_ANYONE});

    process.env.GCP_PROJECT = 'test-project';
    process.env.QUEUE_NAME = 'test-queue';
    process.env.FUNCTION_REGION = 'us-central1';
    // Call the process method
    await actionHandler.process();

    expect(mockUpdate).not.toHaveBeenCalled();
    // since the schedule date is in the past, the form will show again
    expect(ScheduleClosePollFormCard).toHaveBeenCalled();
    expect(mockScheduleCreateClosePollFormCard).toHaveBeenCalled();
  });
});
it('should update message if close_schedule_time is correct', async () => {
  const ms = Date.now() + dummyLocalTimezone.offset + 1000000;
  // Create an instance of ActionHandler
  const actionHandler = new ActionHandler({
    common: {
      invokedFunction: 'schedule_close_poll',
      formInputs: {
        close_schedule_time: {dateTimeInput: {msSinceEpoch: ms.toString()}},
        auto_mention: {stringInputs: {value: ['1']}},
      },
      timeZone: {'id': dummyLocalTimezone.id, 'offset': dummyLocalTimezone.offset},
      userLocale: dummyLocalTimezone.locale,
    },
    message: {'name': 'anu'},
    user: {name: 'creator'},
  });

  const state = {
    type: ClosableType.CLOSEABLE_BY_CREATOR,
    author: {name: 'creator', displayName: 'creator userzzzz'}, closedTime: undefined,

  };
  actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
  mockUpdate.mockReturnValue(state);
  process.env.GCP_PROJECT = 'test-project';
  process.env.QUEUE_NAME = 'test-queue';
  process.env.FUNCTION_REGION = 'us-central1';

  // Call the process method
  await actionHandler.scheduleClosePoll();

  expect(actionHandler.getEventPollState).toHaveBeenCalled();
  expect(mockUpdate).toHaveBeenCalled();
  // since the schedule date is in the past, the form will show again
  expect(ScheduleClosePollFormCard).not.toHaveBeenCalled();

  expect(PollCard).toHaveBeenCalledWith(state, dummyLocalTimezone);
  expect(state.closedTime).toEqual(ms - dummyLocalTimezone.offset);
  // todo: create task toHaveBeenCalled
});


it('voteForm action', async () => {
  const state = {
    type: ClosableType.CLOSEABLE_BY_CREATOR,
    author: {name: 'creator'},
    choices: ['a', 'b'],
    votes: {},
  };
  const event = {
    user: {name: '1123124124124', displayName: 'creator'},
    common: {
      parameters: {
        index: '1',
      },
      timeZone: {'id': dummyLocalTimezone.id, 'offset': dummyLocalTimezone.offset},
      userLocale: dummyLocalTimezone.locale,
    },
    message: {
      thread: {
        'name': 'spaces/AAAAN0lf83o/threads/DJXfo5DXcTA',
      },
      cardsV2: [{cardId: 'card', card: {}}],
    },
  };
  const actionHandler = new ActionHandler(event);
  actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
  // Act
  await actionHandler.voteForm();
  expect(PollCard).toHaveBeenCalledWith(state, dummyLocalTimezone);
  expect(PollDialogCard).toHaveBeenCalledWith(state, dummyLocalTimezone, {name: 'creator', uid: '1123124124124'});
  expect(mockCreatePollDialogCard).toHaveBeenCalled();
});


it('switchVote action', async () => {
  const event = {
    common: {
      parameters: {
      },
    },
  };
  const actionHandler = new ActionHandler(event);

  await expect(async () => {
    await actionHandler.voteForm();
  }).rejects.toThrowError('Index Out of Bounds');
});

describe('server-side guards', () => {
  const baseEvent = (extra = {}) => ({
    user: {name: 'users/voter', displayName: 'Voter'},
    common: {parameters: {index: '0'}},
    message: {
      name: 'spaces/a/messages/b',
      thread: {name: 'spaces/a/threads/t'},
      cardsV2: [{cardId: 'card', card: {}}],
    },
    ...extra,
  });

  it('does not record a vote on a closed poll', () => {
    const state = {choices: ['a', 'b'], votes: {}, closedTime: Date.now() - 1000};
    const actionHandler = new ActionHandler(baseEvent());
    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
    actionHandler.recordVote();
    expect(state.votes).toEqual({});
    expect(PollCard).toHaveBeenCalledWith(state, DEFAULT_LOCALE_TIMEZONE);
  });

  it.each(['-1', '2', 'abc'])('rejects an invalid vote index %s', (index) => {
    const state = {choices: ['a', 'b'], votes: {}};
    const actionHandler = new ActionHandler(baseEvent({common: {parameters: {index}}}));
    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
    expect(() => actionHandler.recordVote()).toThrow('Index Out of Bounds');
    expect(state.votes).toEqual({});
  });

  it('rejects a vote from the dialog on a closed poll', async () => {
    const state = {choices: ['a', 'b'], votes: {}, closedTime: Date.now() - 1000};
    const actionHandler = new ActionHandler(baseEvent());
    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
    const result = await actionHandler.voteForm();
    expect(result).toEqual(createStatusActionResponse('This poll is already closed', 'FAILED_PRECONDITION'));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ['', {choices: ['a'], optionable: true}, 'Option can not be empty'],
    ['A', {choices: ['a'], optionable: true}, 'This option already exists'],
    ['c', {choices: ['a'], optionable: false}, 'This poll does not allow adding options'],
    ['c', {choices: ['a'], optionable: true, closedTime: Date.now() - 1000}, 'This poll is already closed'],
  ])('rejects adding option "%s"', async (value, state, message) => {
    const actionHandler = new ActionHandler(baseEvent({
      common: {formInputs: {value: {stringInputs: {value: [value]}}}},
    }));
    actionHandler.getEventPollState = jest.fn().mockReturnValue(state);
    const result = await actionHandler.saveOption();
    expect(result).toEqual(createStatusActionResponse(message, 'INVALID_ARGUMENT'));
    expect(state.choices).toEqual(['a']);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('does not let a non-creator schedule closing a creator-only poll', async () => {
    const state = {type: ClosableType.CLOSEABLE_BY_CREATOR, author: {name: 'users/creator'}};
    const denied = createStatusActionResponse('This poll can not be closed by you', 'PERMISSION_DENIED');

    const formHandler = new ActionHandler(baseEvent());
    formHandler.getEventPollState = jest.fn().mockReturnValue(state);
    expect(formHandler.scheduleClosePollForm()).toEqual(denied);

    const submitHandler = new ActionHandler(baseEvent({
      common: {formInputs: {close_schedule_time: {dateTimeInput: {msSinceEpoch: `${Date.now() + 3600000}`}}}},
    }));
    submitHandler.getEventPollState = jest.fn().mockReturnValue(state);
    expect(await submitHandler.scheduleClosePoll()).toEqual(denied);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe('scheduleClosePoll ordering', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const makeHandler = () => {
    const actionHandler = new ActionHandler({
      common: {
        invokedFunction: 'schedule_close_poll',
        formInputs: {close_schedule_time: {dateTimeInput: {msSinceEpoch: `${Date.now() + 3600000}`}}},
      },
      message: {name: 'spaces/a/messages/b'},
      user: {name: 'users/creator'},
    });
    actionHandler.getEventPollState = jest.fn().mockReturnValue({
      type: ClosableType.CLOSEABLE_BY_CREATOR, author: {name: 'users/creator'}, choices: ['a'],
    });
    return actionHandler;
  };

  it('saves the new schedule in the message before creating the tasks', async () => {
    const order: string[] = [];
    mockUpdate.mockImplementation(async () => {
      order.push('update');
      return {status: 200};
    });
    const taskSpy = jest.spyOn(taskHelper, 'createAutoCloseTask').mockImplementation(async () => {
      order.push('task');
    });
    const result = await makeHandler().scheduleClosePoll();
    expect(order).toEqual(['update', 'task']);
    expect(taskSpy).toHaveBeenCalledWith(expect.objectContaining({autoClose: true}), 'spaces/a/messages/b');
    expect(result).toEqual(createStatusActionResponse('Poll is scheduled to close', 'OK'));
  });

  it('does not create tasks when the message update fails', async () => {
    mockUpdate.mockResolvedValue({status: 500});
    const taskSpy = jest.spyOn(taskHelper, 'createAutoCloseTask').mockResolvedValue(undefined);
    const result = await makeHandler().scheduleClosePoll();
    expect(taskSpy).not.toHaveBeenCalled();
    expect(result).toEqual(createStatusActionResponse('Failed to schedule close poll. Unknown reason', 'UNKNOWN'));
  });

  it('reports a failure when the task can not be created', async () => {
    mockUpdate.mockResolvedValue({status: 200});
    jest.spyOn(taskHelper, 'createAutoCloseTask').mockRejectedValue(new Error('Missing env'));
    const result = await makeHandler().scheduleClosePoll();
    expect(result).toEqual(createStatusActionResponse('Failed to schedule close poll. Unknown reason', 'UNKNOWN'));
  });
});
