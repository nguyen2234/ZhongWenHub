namespace ZhongWenHub.Data.Constants;

public static class RoleConstants
{
    public const string Admin = "ADMIN";
    public const string ContentManager = "CONTENT_MANAGER";
    public const string Teacher = "TEACHER";
    // Deprecated. Existing records may still reference this value; it is no longer provisioned or authorized.
    public const string Support = "SUPPORT";
    public const string Student = "STUDENT";

    public static readonly IReadOnlyList<string> AllRoles = new[]
    {
        Admin,
        ContentManager,
        Teacher,
        Student
    };
}
