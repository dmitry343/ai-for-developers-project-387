import "@typespec/http";
import "@typespec/openapi";

using Http;
using OpenAPI;

/** API of the call calendar: the owner publishes meeting types, guests book free slots. */
@service(#{ title: "Call Calendar API" })
@server("/", "Same origin as the SPA: every path starts with /api")
namespace CallCalendar;

/** Application status reported by the health check. */
enum HealthStatus {
  ok: "ok",
}

/** Health check result. */
@example(#{ status: HealthStatus.ok })
model Health {
  /** Always `ok` while the application can serve requests. */
  @example(HealthStatus.ok)
  status: HealthStatus;
}

@route("/api/health")
@tag("System")
interface System {
  /** Reports that the backend is up. */
  @get
  @operationId("getHealth")
  @opExample(#{
    returnType: #{ statusCode: 200, body: #{ status: HealthStatus.ok } },
  })
  health(): {
    @statusCode statusCode: 200;
    @body body: Health;
  };
}

/** Machine-readable reason of a failed request; clients choose their own text by it. */
enum ErrorCode {
  /** Request fields are invalid; `errors` lists the messages per field. */
  validation_failed: "validation_failed",

  /** Unknown meeting type or unknown path under `/api`. */
  not_found: "not_found",

  /** The path exists but does not support the method; the `Allow` header lists the supported ones. */
  method_not_allowed: "method_not_allowed",

  /** The requested start is not among the current free slots. */
  slot_unavailable: "slot_unavailable",

  /** The database is busy; retry after `Retry-After` seconds. */
  service_unavailable: "service_unavailable",

  /** Unexpected server failure; details are written to the server log only. */
  internal_error: "internal_error",
}

/** Body of every failed response under `/api`, whatever the `Accept` header. */
@example(#{ code: ErrorCode.not_found, message: "Ресурс не найден." })
model Error {
  /** Machine-readable reason. */
  @example(ErrorCode.not_found)
  code: ErrorCode;

  /** Human-readable message in Russian; a fallback for clients that have no text of their own for `code`. */
  @example("Ресурс не найден.")
  message: string;

  /** Only for `validation_failed`: messages per request field. */
  @example(#{ name: #["Поле name обязательно."] })
  errors?: Record<string[]>;
}

/*
 * Error responses take the action of their operation as a template argument: each response of the
 * OpenAPI document then gets its own description (vacuum `description-duplication`).
 */

/** Unexpected server failure; details are written to the server log only. */
@error
@doc("Unexpected server failure while ${Action}; details are written to the server log only.")
model InternalServerErrorResponse<Action extends valueof string> {
  @statusCode statusCode: 500;
  @body body: Error;
}

/** Unknown meeting type: no meeting type has the id of the path, whatever its format. */
@error
@doc("Unknown meeting type while ${Action}: no meeting type has this id, whatever its format.")
model MeetingTypeNotFoundResponse<Action extends valueof string> {
  @statusCode statusCode: 404;
  @body body: Error;
}

/** Error responses every operation except the health check may return; `Action` names the operation. */
alias CommonErrors<Action extends valueof string> = InternalServerErrorResponse<Action>;

/** Invalid request fields; `errors` lists the messages per field of the request. */
@error
@doc("Invalid request fields while ${Action}; `errors` lists the messages per field of the request.")
model ValidationFailedResponse<Action extends valueof string> {
  @statusCode statusCode: 422;
  @body body: Error;
}

/** The requested start is not among the current free slots; nothing is disclosed about other meetings. */
@error
@doc("The start is not among the current free slots while ${Action}, for whatever reason; nothing is disclosed about other meetings.")
model SlotUnavailableResponse<Action extends valueof string> {
  @statusCode statusCode: 409;
  @body body: Error;
}

/** The database stayed busy; not a conflict, the same request may be retried. */
@error
@doc("The database stayed busy while ${Action}; not a conflict, the same request may be retried after `Retry-After` seconds.")
model ServiceUnavailableResponse<Action extends valueof string> {
  @statusCode statusCode: 503;

  @doc("Seconds to wait before retrying the same request after the database stayed busy while ${Action}.")
  @header("Retry-After")
  retryAfter: int32;

  @body body: Error;
}

/** Path parameter of the operations of one meeting type. */
model MeetingTypeIdParameter {
  /** Id of the meeting type; any unknown or malformed value answers 404. */
  @path meetingTypeId: string;
}

/** Template of a meeting that guests book; never changes after creation. */
@example(#{
  id: "intro",
  name: "Знакомство",
  description: "Короткий звонок, чтобы познакомиться и обсудить задачу",
  durationMinutes: 30,
})
model MeetingType {
  /** Unique identifier, part of the guest page address `/book/{id}`. */
  @pattern("^[a-z0-9]+(-[a-z0-9]+)*$")
  @minLength(3)
  @maxLength(64)
  @example("intro")
  id: string;

  /** Name shown to guests. */
  @minLength(1)
  @maxLength(100)
  @example("Знакомство")
  name: string;

  /** Plain text with line breaks preserved; `null` when there is no description. */
  @maxLength(1000)
  @example("Короткий звонок, чтобы познакомиться и обсудить задачу")
  description: string | null;

  /** Meeting length in minutes. */
  @minValue(5)
  @maxValue(720)
  @example(30)
  durationMinutes: int32;
}

/** Meeting types in creation order, oldest first. */
model MeetingTypeList {
  /** Meeting types, oldest first. */
  @example(#[
    #{
      id: "intro",
      name: "Знакомство",
      description: "Короткий звонок, чтобы познакомиться и обсудить задачу",
      durationMinutes: 30,
    }
  ])
  items: MeetingType[];
}

/** The catalog of meeting types. */
model MeetingTypeListResponse {
  @statusCode statusCode: 200;
  @body body: MeetingTypeList;
}

/** The meeting type. */
model MeetingTypeResponse {
  @statusCode statusCode: 200;
  @body body: MeetingType;
}

/** Окно бронирования: today and the next 13 days in the owner time zone. */
model BookingWindow {
  /** Midnight of today in the owner time zone, with its offset. */
  @example(offsetDateTime.fromISO("2026-12-08T00:00:00+03:00"))
  start: offsetDateTime;

  /** Midnight after the 14th day in the owner time zone, with its offset; not part of the window. */
  @example(offsetDateTime.fromISO("2026-12-22T00:00:00+03:00"))
  end: offsetDateTime;
}

/** Free slots of a meeting type at the moment of the request. */
model Slots {
  /**
   * Moments at which a meeting of this type can start, ascending, without duplicates, with the offset
   * of the owner time zone. A slot ends `durationMinutes` after its start. Empty when nothing is free.
   */
  @example(#[offsetDateTime.fromISO("2026-12-08T10:00:00+03:00")])
  slots: offsetDateTime[];

  /** The booking window the slots belong to. */
  @example(#{
    start: offsetDateTime.fromISO("2026-12-08T00:00:00+03:00"),
    end: offsetDateTime.fromISO("2026-12-22T00:00:00+03:00"),
  })
  bookingWindow: BookingWindow;

  /** IANA name of the owner time zone. */
  @example("Europe/Moscow")
  ownerTimeZone: string;
}

/** Free slots of the meeting type. */
model SlotsResponse {
  @statusCode statusCode: 200;
  @body body: Slots;
}

/** What the owner sends to create a meeting type. */
@example(#{
  id: "strategy-session",
  name: "Стратегическая сессия",
  description: "Разбор целей на квартал",
  durationMinutes: 90,
})
model CreateMeetingTypeRequest {
  /**
   * Unique identifier, part of the guest page address `/book/{id}`; cannot be changed later. Lower-case
   * Latin letters, digits and single hyphens between them.
   */
  @pattern("^[a-z0-9]+(-[a-z0-9]+)*$")
  @minLength(3)
  @maxLength(64)
  @example("strategy-session")
  id: string;

  /** Name shown to guests; trimmed. */
  @minLength(1)
  @maxLength(100)
  @example("Стратегическая сессия")
  name: string;

  /** Optional plain text with line breaks; trimmed, empty after trimming means none. */
  @maxLength(1000)
  @example("Разбор целей на квартал")
  description?: string;

  /** Meeting length in minutes, any whole number in range. */
  @minValue(5)
  @maxValue(720)
  @example(90)
  durationMinutes: int32;
}

/** The created meeting type. */
model MeetingTypeCreatedResponse {
  @statusCode statusCode: 201;
  @body body: MeetingType;
}

@route("/api/meeting-types")
interface MeetingTypes {
  /** Lists every meeting type in creation order, oldest first. */
  @get
  @tag("Guest")
  @operationId("listMeetingTypes")
  @opExample(
    #{
      returnType: #{
        statusCode: 200,
        body: #{
          items: #[
            #{
              id: "intro",
              name: "Знакомство",
              description: "Короткий звонок, чтобы познакомиться и обсудить задачу",
              durationMinutes: 30,
            },
            #{
              id: "consultation",
              name: "Консультация",
              description: "Подробный разбор вашего вопроса",
              durationMinutes: 60,
            }
          ],
        },
      },
    },
    #{ title: "Demo meeting types" }
  )
  @opExample(
    #{
      returnType: #{
        statusCode: 500,
        body: #{
          code: ErrorCode.internal_error,
          message: "Внутренняя ошибка сервера.",
        },
      },
    },
    #{ title: "Internal error" }
  )
  list(): MeetingTypeListResponse | CommonErrors<"listing meeting types">;

  /**
   * Creates a meeting type; it is added at the end of the catalog. An id that is already taken is a field
   * error of `id`. Meeting types are never changed or deleted.
   */
  @post
  @tag("Owner")
  @operationId("createMeetingType")
  @opExample(
    #{
      parameters: #{
        body: #{
          id: "strategy-session",
          name: "Стратегическая сессия",
          description: "Разбор целей на квартал",
          durationMinutes: 90,
        },
      },
      returnType: #{
        statusCode: 201,
        body: #{
          id: "strategy-session",
          name: "Стратегическая сессия",
          description: "Разбор целей на квартал",
          durationMinutes: 90,
        },
      },
    },
    #{ title: "Created meeting type" }
  )
  @opExample(
    #{
      parameters: #{
        body: #{ id: "intro", name: "Знакомство", durationMinutes: 30 },
      },
      returnType: #{
        statusCode: 422,
        body: #{
          code: ErrorCode.validation_failed,
          message: "Проверьте введённые данные.",
          errors: #{ id: #["Этот идентификатор уже занят. Выберите другой."] },
        },
      },
    },
    #{ title: "Id already taken" }
  )
  @opExample(
    #{
      parameters: #{
        body: #{
          id: "strategy-session",
          name: "Стратегическая сессия",
          durationMinutes: 90,
        },
      },
      returnType: #{
        statusCode: 503,
        retryAfter: 1,
        body: #{
          code: ErrorCode.service_unavailable,
          message: "Сервис временно занят. Повторите запрос.",
        },
      },
    },
    #{ title: "Database busy" }
  )
  @opExample(
    #{
      parameters: #{
        body: #{
          id: "strategy-session",
          name: "Стратегическая сессия",
          durationMinutes: 90,
        },
      },
      returnType: #{
        statusCode: 500,
        body: #{
          code: ErrorCode.internal_error,
          message: "Внутренняя ошибка сервера.",
        },
      },
    },
    #{ title: "Internal error" }
  )
  create(
    /** The new meeting type. */
    @body body: CreateMeetingTypeRequest,
  ):
    | MeetingTypeCreatedResponse
    | ValidationFailedResponse<"creating a meeting type">
    | ServiceUnavailableResponse<"creating a meeting type">
    | CommonErrors<"creating a meeting type">;

  /** Returns one meeting type by its id. */
  @get
  @route("{meetingTypeId}")
  @tag("Guest")
  @operationId("getMeetingType")
  @opExample(
    #{
      parameters: #{ meetingTypeId: "intro" },
      returnType: #{
        statusCode: 200,
        body: #{
          id: "intro",
          name: "Знакомство",
          description: "Короткий звонок, чтобы познакомиться и обсудить задачу",
          durationMinutes: 30,
        },
      },
    },
    #{ title: "Demo meeting type" }
  )
  @opExample(
    #{
      parameters: #{ meetingTypeId: "no-such-type" },
      returnType: #{
        statusCode: 404,
        body: #{ code: ErrorCode.not_found, message: "Ресурс не найден." },
      },
    },
    #{ title: "Unknown meeting type" }
  )
  @opExample(
    #{
      parameters: #{ meetingTypeId: "intro" },
      returnType: #{
        statusCode: 500,
        body: #{
          code: ErrorCode.internal_error,
          message: "Внутренняя ошибка сервера.",
        },
      },
    },
    #{ title: "Internal error" }
  )
  get(...MeetingTypeIdParameter):
    | MeetingTypeResponse
    | MeetingTypeNotFoundResponse<"getting the meeting type">
    | CommonErrors<"getting the meeting type">;

  /**
   * Lists the free slots of a meeting type in the booking window at the moment of the request, computed
   * from the schedule rules of the server configuration. Busy time of other meetings is never disclosed.
   */
  @get
  @route("{meetingTypeId}/slots")
  @tag("Guest")
  @operationId("listSlots")
  @opExample(
    #{
      parameters: #{ meetingTypeId: "consultation" },
      returnType: #{
        statusCode: 200,
        body: #{
          slots: #[
            offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
            offsetDateTime.fromISO("2026-12-08T10:30:00+03:00"),
            offsetDateTime.fromISO("2026-12-09T09:00:00+03:00")
          ],
          bookingWindow: #{
            start: offsetDateTime.fromISO("2026-12-08T00:00:00+03:00"),
            end: offsetDateTime.fromISO("2026-12-22T00:00:00+03:00"),
          },
          ownerTimeZone: "Europe/Moscow",
        },
      },
    },
    #{ title: "Free slots of a demo meeting type" }
  )
  @opExample(
    #{
      parameters: #{ meetingTypeId: "no-such-type" },
      returnType: #{
        statusCode: 404,
        body: #{ code: ErrorCode.not_found, message: "Ресурс не найден." },
      },
    },
    #{ title: "Unknown meeting type" }
  )
  @opExample(
    #{
      parameters: #{ meetingTypeId: "consultation" },
      returnType: #{
        statusCode: 500,
        body: #{
          code: ErrorCode.internal_error,
          message: "Внутренняя ошибка сервера.",
        },
      },
    },
    #{ title: "Internal error" }
  )
  listSlots(...MeetingTypeIdParameter):
    | SlotsResponse
    | MeetingTypeNotFoundResponse<"listing free slots">
    | CommonErrors<"listing free slots">;
}

/** Бронирование: what the guest sends to book a free slot. */
@example(#{
  start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
  guestName: "Анна Иванова",
  guestEmail: "anna@example.com",
  guestTopic: "Запуск проекта",
  guestComment: "Хочу обсудить запуск проекта",
})
model CreateMeetingRequest {
  /** Start of the meeting, one of the free slots; ISO 8601 with a mandatory offset, any offset. */
  @example(offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"))
  start: offsetDateTime;

  /** Guest name, any characters; trimmed. */
  @minLength(1)
  @maxLength(100)
  @example("Анна Иванова")
  guestName: string;

  /** Guest email, checked for syntax only; trimmed, otherwise stored as entered. */
  @minLength(1)
  @maxLength(254)
  @example("anna@example.com")
  guestEmail: string;

  /**
   * Topic of the meeting, required plain text; trimmed, at least 1 and at most 100 characters after
   * trimming. There is no `maxLength` here: OpenAPI measures the raw string, while the server checks
   * the trimmed one, so a 100-character topic with surrounding spaces is valid.
   */
  @minLength(1)
  @example("Запуск проекта")
  guestTopic: string;

  /** Optional comment for the owner, plain text with line breaks; empty after trimming means none. */
  @maxLength(1000)
  @example("Хочу обсудить запуск проекта")
  guestComment?: string;
}

/** The meeting type a meeting belongs to. */
@example(#{ id: "intro", name: "Знакомство" })
model MeetingTypeSummary {
  /** Id of the meeting type. */
  @example("intro")
  id: string;

  /** Name of the meeting type. */
  @example("Знакомство")
  name: string;
}

/** Встреча: a booked interval `[start, end)` of a meeting type; meetings never overlap. */
@example(#{
  id: "01kc0q3t9v6s8w2y4a5b7c9d1e",
  meetingType: #{ id: "intro", name: "Знакомство" },
  start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
  end: offsetDateTime.fromISO("2026-12-08T10:30:00+03:00"),
  guestName: "Анна Иванова",
  guestEmail: "anna@example.com",
  guestTopic: "Запуск проекта",
  guestComment: "Хочу обсудить запуск проекта",
})
model Meeting {
  /** ULID of the meeting, lower case. */
  @pattern("^[0-9a-hjkmnp-tv-z]{26}$")
  @example("01kc0q3t9v6s8w2y4a5b7c9d1e")
  id: string;

  /** The meeting type the guest booked. */
  meetingType: MeetingTypeSummary;

  /** Start of the meeting, with the offset of the owner time zone. */
  @example(offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"))
  start: offsetDateTime;

  /** End of the meeting (start plus the duration of its type), with the offset of the owner time zone. */
  @example(offsetDateTime.fromISO("2026-12-08T10:30:00+03:00"))
  end: offsetDateTime;

  /** Guest name. */
  @example("Анна Иванова")
  guestName: string;

  /** Guest email as entered. */
  @example("anna@example.com")
  guestEmail: string;

  /** Topic of the meeting; `null` only for meetings booked before the topic was required. */
  @example("Запуск проекта")
  guestTopic: string | null;

  /** Guest comment; `null` when there is none. */
  @example("Хочу обсудить запуск проекта")
  guestComment: string | null;
}

/** The booked meeting. */
model MeetingCreatedResponse {
  @statusCode statusCode: 201;
  @body body: Meeting;
}

@route("/api/meeting-types/{meetingTypeId}/meetings")
interface Meetings {
  /**
   * Бронирование: books a meeting of the meeting type at a start that is a free slot at the moment of
   * the request. Two meetings never overlap, whatever the order of concurrent requests.
   */
  @post
  @tag("Guest")
  @operationId("createMeeting")
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "intro",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna@example.com",
          guestTopic: "Запуск проекта",
          guestComment: "Хочу обсудить запуск проекта",
        },
      },
      returnType: #{
        statusCode: 201,
        body: #{
          id: "01kc0q3t9v6s8w2y4a5b7c9d1e",
          meetingType: #{ id: "intro", name: "Знакомство" },
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          end: offsetDateTime.fromISO("2026-12-08T10:30:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna@example.com",
          guestTopic: "Запуск проекта",
          guestComment: "Хочу обсудить запуск проекта",
        },
      },
    },
    #{ title: "Booked meeting" }
  )
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "no-such-type",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna@example.com",
          guestTopic: "Запуск проекта",
        },
      },
      returnType: #{
        statusCode: 404,
        body: #{ code: ErrorCode.not_found, message: "Ресурс не найден." },
      },
    },
    #{ title: "Unknown meeting type" }
  )
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "consultation",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Пётр Смирнов",
          guestEmail: "petr@example.com",
          guestTopic: "Обсуждение задачи",
        },
      },
      returnType: #{
        statusCode: 409,
        body: #{
          code: ErrorCode.slot_unavailable,
          message: "Это время уже недоступно. Выберите другое время.",
        },
      },
    },
    #{ title: "Slot unavailable" }
  )
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "intro",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna",
          guestTopic: "Запуск проекта",
        },
      },
      returnType: #{
        statusCode: 422,
        body: #{
          code: ErrorCode.validation_failed,
          message: "Проверьте введённые данные.",
          errors: #{
            guestEmail: #[
              "Поле «email» должно быть корректным адресом электронной почты."
            ],
          },
        },
      },
    },
    #{ title: "Invalid email" }
  )
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "intro",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna@example.com",
          guestTopic: "   ",
        },
      },
      returnType: #{
        statusCode: 422,
        body: #{
          code: ErrorCode.validation_failed,
          message: "Проверьте введённые данные.",
          errors: #{ guestTopic: #["Поле «тема встречи» обязательно."] },
        },
      },
    },
    #{ title: "Invalid topic" }
  )
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "intro",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna@example.com",
          guestTopic: "Запуск проекта",
        },
      },
      returnType: #{
        statusCode: 503,
        retryAfter: 1,
        body: #{
          code: ErrorCode.service_unavailable,
          message: "Сервис временно занят. Повторите запрос.",
        },
      },
    },
    #{ title: "Database busy" }
  )
  @opExample(
    #{
      parameters: #{
        meetingTypeId: "intro",
        body: #{
          start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
          guestName: "Анна Иванова",
          guestEmail: "anna@example.com",
          guestTopic: "Запуск проекта",
        },
      },
      returnType: #{
        statusCode: 500,
        body: #{
          code: ErrorCode.internal_error,
          message: "Внутренняя ошибка сервера.",
        },
      },
    },
    #{ title: "Internal error" }
  )
  create(
    ...MeetingTypeIdParameter,

    /** The chosen free slot and the guest data. */
    @body body: CreateMeetingRequest,
  ):
    | MeetingCreatedResponse
    | MeetingTypeNotFoundResponse<"booking a meeting">
    | SlotUnavailableResponse<"booking a meeting">
    | ValidationFailedResponse<"booking a meeting">
    | ServiceUnavailableResponse<"booking a meeting">
    | CommonErrors<"booking a meeting">;
}

/** Предстоящие встречи: every meeting that has not ended yet, of any type, by start. */
model MeetingList {
  /** Meetings whose end is later than the moment of the request, including one in progress, earliest start first. */
  @example(#[
    #{
      id: "01kc0q3t9v6s8w2y4a5b7c9d1e",
      meetingType: #{ id: "intro", name: "Знакомство" },
      start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
      end: offsetDateTime.fromISO("2026-12-08T10:30:00+03:00"),
      guestName: "Анна Иванова",
      guestEmail: "anna@example.com",
      guestTopic: "Запуск проекта",
      guestComment: "Хочу обсудить запуск проекта",
    }
  ])
  items: Meeting[];

  /** IANA name of the owner time zone, the offset of every moment of the list. */
  @example("Europe/Moscow")
  ownerTimeZone: string;
}

/** The upcoming meetings. */
model MeetingListResponse {
  @statusCode statusCode: 200;
  @body body: MeetingList;
}

@route("/api/meetings")
interface UpcomingMeetings {
  /**
   * Lists the upcoming meetings of every meeting type, earliest start first: a meeting stays in the list
   * until its end, also outside the booking window. No paging.
   */
  @get
  @tag("Owner")
  @operationId("listMeetings")
  @opExample(
    #{
      returnType: #{
        statusCode: 200,
        body: #{
          items: #[
            #{
              id: "01kc0q3t9v6s8w2y4a5b7c9d1e",
              meetingType: #{ id: "intro", name: "Знакомство" },
              start: offsetDateTime.fromISO("2026-12-08T10:00:00+03:00"),
              end: offsetDateTime.fromISO("2026-12-08T10:30:00+03:00"),
              guestName: "Анна Иванова",
              guestEmail: "anna@example.com",
              guestTopic: "Запуск проекта",
              guestComment: "Хочу обсудить запуск проекта",
            },
            #{
              id: "01kc0q5x2m4n6p8r0s1t3v5w7y",
              meetingType: #{ id: "consultation", name: "Консультация" },
              start: offsetDateTime.fromISO("2026-12-09T14:00:00+03:00"),
              end: offsetDateTime.fromISO("2026-12-09T15:00:00+03:00"),
              guestName: "Пётр Смирнов",
              guestEmail: "petr@example.com",
              guestTopic: null,
              guestComment: null,
            }
          ],
          ownerTimeZone: "Europe/Moscow",
        },
      },
    },
    #{ title: "Upcoming meetings" }
  )
  @opExample(
    #{
      returnType: #{
        statusCode: 500,
        body: #{
          code: ErrorCode.internal_error,
          message: "Внутренняя ошибка сервера.",
        },
      },
    },
    #{ title: "Internal error" }
  )
  list(): MeetingListResponse | CommonErrors<"listing upcoming meetings">;
}
