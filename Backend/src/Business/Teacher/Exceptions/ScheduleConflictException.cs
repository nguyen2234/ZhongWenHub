using System;

namespace ZhongWenHub.Business.Teacher.Exceptions;

/// <summary>
/// Domain exception thrown when an operation conflicts with an immutable official schedule
/// or encounters a concurrent schedule modification/confirmation.
/// </summary>
public class ScheduleConflictException : InvalidOperationException
{
    public string ErrorCode { get; }

    public ScheduleConflictException(string message, string errorCode = "SCHEDULE_CONFLICT")
        : base(message)
    {
        ErrorCode = errorCode;
    }

    public ScheduleConflictException(string message, Exception innerException, string errorCode = "SCHEDULE_CONFLICT")
        : base(message, innerException)
    {
        ErrorCode = errorCode;
    }
}
